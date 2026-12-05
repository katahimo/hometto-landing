import { COOKIE_NAME } from "@shared/const";
import {
  AVATAR_ITEM_COSTS,
  COOPERATION_REWARD,
  canChangeRole,
  inputs,
  isAvatarItemId,
  listInput,
} from "@shared/schemas";
import { toPublicUser, toSelfUser } from "@shared/userView";
import { TRPCError } from "@trpc/server";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router, staffProcedure } from "./_core/trpc";
import * as db from "./db";
import * as symbolBlockchain from "./symbolBlockchain";

const notFound = (message: string) => new TRPCError({ code: "NOT_FOUND", message });
const forbidden = (message: string) => new TRPCError({ code: "FORBIDDEN", message });
const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

/** Symbol アカウントがなければ作って保存し、返す */
async function ensureSymbolAccount(userId: number) {
  const existing = await db.getUserSymbolAccount(userId);
  if (existing?.symbolPrivateKey && existing.symbolAddress) {
    return { privateKey: existing.symbolPrivateKey, address: existing.symbolAddress };
  }
  const account = symbolBlockchain.generateNewAccount();
  await db.updateUserSymbolAccount(userId, {
    symbolPrivateKey: account.privateKey,
    symbolPublicKey: account.publicKey,
    symbolAddress: account.address,
  });
  return { privateKey: account.privateKey, address: account.address };
}

/**
 * Symbol への記録はベストエフォート。失敗しても DB の記録は残す。
 * 公開チェーンに残るため、子どもが書いた自由記述のメッセージは載せない。
 */
async function recordOnChain(fromUserId: number, toUserId: number, message: string) {
  try {
    const sender = await ensureSymbolAccount(fromUserId);
    const recipient = await ensureSymbolAccount(toUserId);
    const result = await symbolBlockchain.recordTokenTransaction(
      sender.privateKey,
      recipient.address,
      message
    );
    return result.success ? result.hash : undefined;
  } catch (error) {
    console.error("[Symbol] Failed to record on blockchain:", error);
    return undefined;
  }
}

async function participantsWithUser(cooperationId: number) {
  const rows = await db.getCooperationParticipants(cooperationId);
  return rows.map(row => ({ ...row, user: row.user ? toPublicUser(row.user) : null }));
}

export const appRouter = router({
  // socket.io などを足す場合は server/_core/index.ts に登録する。API は /api/ 配下に置く
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => (ctx.user ? toSelfUser(ctx.user) : null)),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      // ログイン時（_core/oauth.ts）と同じ名前の Cookie を消す
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  user: router({
    getProfile: protectedProcedure.query(({ ctx }) => toSelfUser(ctx.user)),

    updateProfile: protectedProcedure
      .input(inputs.updateProfile)
      .mutation(async ({ ctx, input }) => {
        const accessory = input.avatarAccessory;
        if (accessory && accessory !== "none" && !(await db.isItemUnlocked(ctx.user.id, accessory))) {
          throw forbidden("まだアンロックしていないアイテムです");
        }
        await db.updateUserProfile(ctx.user.id, input);
        return { success: true };
      }),

    getAllUsers: protectedProcedure.query(async () => {
      const users = await db.getAllUsers();
      return users.map(toPublicUser);
    }),
  }),

  role: router({
    updateUserRole: protectedProcedure
      .input(inputs.updateUserRole)
      .mutation(async ({ ctx, input }) => {
        if (!canChangeRole(ctx.user, input.userId, input.role)) {
          throw forbidden("このロールは管理者だけが設定できます");
        }
        await db.updateUserRole(input.userId, input.role);
        return { success: true };
      }),

    assignToClass: staffProcedure
      .input(inputs.assignToClass)
      .mutation(async ({ input }) => {
        if (!(await db.getClassById(input.classId))) throw notFound("Class not found");
        await db.assignUserToClass(input.userId, input.classId);
        return { success: true };
      }),
  }),

  // ほめっとくん（ほめの記録）
  praise: router({
    send: protectedProcedure
      .input(inputs.praiseSend)
      .mutation(async ({ ctx, input }) => {
        if (input.toUserId === ctx.user.id) throw badRequest("自分にはほめっとくんを送れません");
        if (!(await db.getUserById(input.toUserId))) throw notFound("User not found");

        const praiseId = await db.createPraise({
          fromUserId: ctx.user.id,
          toUserId: input.toUserId,
          message: input.message || null,
          stampType: input.stampType,
          tokenAmount: input.tokenAmount,
        });
        await db.updateUserTokenBalance(input.toUserId, input.tokenAmount);

        const hash = await recordOnChain(
          ctx.user.id,
          input.toUserId,
          `Hometto Praise: ${input.stampType} x${input.tokenAmount}`
        );
        if (hash) await db.updatePraiseBlockchainTxHash(praiseId, hash);

        return { success: true, praiseId };
      }),

    getReceived: protectedProcedure
      .input(listInput)
      .query(({ ctx, input }) => db.getPraisesByUserId(ctx.user.id, input.limit)),

    getSent: protectedProcedure
      .input(listInput)
      .query(({ ctx, input }) => db.getPraisesSentByUser(ctx.user.id, input.limit)),

    getAll: protectedProcedure
      .input(listInput)
      .query(({ input }) => db.getAllPraises(input.limit)),
  }),

  // きずなっぴ（協力）
  cooperation: router({
    create: protectedProcedure
      .input(inputs.cooperationCreate)
      .mutation(async ({ ctx, input }) => {
        const cooperationId = await db.createCooperation({
          title: input.title,
          description: input.description || null,
          requiredApprovals: input.requiredApprovals,
          currentApprovals: 0,
        });
        // 作成者を参加者として追加（未承認）
        await db.addCooperationParticipant({ cooperationId, userId: ctx.user.id, approved: 0 });
        return { id: cooperationId, success: true };
      }),

    approve: protectedProcedure
      .input(inputs.cooperationApprove)
      .mutation(async ({ ctx, input }) => {
        const cooperation = await db.getCooperationById(input.cooperationId);
        if (!cooperation) throw notFound("Cooperation record not found");

        let participants = await db.getCooperationParticipants(cooperation.id);
        const self = participants.find(p => p.userId === ctx.user.id);
        if (self?.approved) return { success: true, allApproved: false };

        if (self) {
          await db.approveCooperationParticipant(cooperation.id, ctx.user.id);
        } else {
          // 空きがあれば、承認と同時にメンバーとして参加する
          if (participants.length >= cooperation.requiredApprovals) {
            throw forbidden("このきずなっぴのメンバーは定員に達しています");
          }
          await db.addCooperationParticipant({
            cooperationId: cooperation.id,
            userId: ctx.user.id,
            approved: 1,
            approvedAt: new Date(),
          });
        }

        // 承認数はカウンタを足し込まず、参加者の承認状態から数え直す（二重承認で増えないように）
        participants = await db.getCooperationParticipants(cooperation.id);
        const approvedCount = participants.filter(p => p.approved).length;
        await db.setCooperationApprovals(cooperation.id, approvedCount);

        const wasComplete = cooperation.currentApprovals >= cooperation.requiredApprovals;
        const allApproved = approvedCount >= cooperation.requiredApprovals;
        if (allApproved && !wasComplete) {
          for (const participant of participants) {
            await db.updateUserTokenBalance(participant.userId, COOPERATION_REWARD);
          }
          const [first, second = first] = participants;
          const hash = await recordOnChain(
            first.userId,
            second.userId,
            `Hometto Cooperation NFT: ${cooperation.title} - Completed by ${participants.length} members`
          );
          if (hash) await db.updateCooperationBlockchainTxHash(cooperation.id, hash);
        }

        return { success: true, allApproved };
      }),

    getById: protectedProcedure.input(inputs.byId).query(async ({ input }) => {
      const cooperation = await db.getCooperationById(input.id);
      if (!cooperation) return null;
      return { ...cooperation, participants: await participantsWithUser(input.id) };
    }),

    getUserCooperations: protectedProcedure
      .input(listInput)
      .query(({ ctx, input }) => db.getUserCooperations(ctx.user.id, input.limit)),

    getAll: protectedProcedure.query(() => db.getAllCooperations()),
  }),

  // アバターアイテム
  avatar: router({
    unlockItem: protectedProcedure
      .input(inputs.unlockItem)
      .mutation(async ({ ctx, input }) => {
        if (!isAvatarItemId(input.itemId)) throw notFound("Item not found");
        if (ctx.user.tokenBalance < AVATAR_ITEM_COSTS[input.itemId]) {
          throw forbidden("ほめっとくんが足りません");
        }
        await db.unlockItem({ userId: ctx.user.id, itemId: input.itemId });
        return { success: true };
      }),

    getUnlockedItems: protectedProcedure.query(({ ctx }) => db.getUserUnlockedItems(ctx.user.id)),
  }),

  // 学校・クラス
  school: router({
    getAll: protectedProcedure.query(() => db.getAllSchools()),

    create: staffProcedure.input(inputs.schoolCreate).mutation(async ({ input }) => {
      const schoolId = await db.createSchool({ name: input.name, address: input.address || null });
      return { id: schoolId, success: true };
    }),
  }),

  class: router({
    getBySchool: protectedProcedure
      .input(inputs.bySchool)
      .query(({ input }) => db.getClassesBySchool(input.schoolId)),

    create: staffProcedure.input(inputs.classCreate).mutation(async ({ input }) => {
      const classId = await db.createClass({
        schoolId: input.schoolId,
        name: input.name,
        grade: input.grade,
        teacherId: input.teacherId,
      });
      return { id: classId, success: true };
    }),
  }),

  stats: router({
    getOverview: protectedProcedure.query(async () => {
      const [allUsers, allPraises, allCooperations] = await Promise.all([
        db.getAllUsers(),
        db.getAllPraises(),
        db.getAllCooperations(),
      ]);
      return {
        totalUsers: allUsers.length,
        totalPraises: allPraises.length,
        totalCooperations: allCooperations.length,
        averagePraisesPerUser: allUsers.length > 0 ? allPraises.length / allUsers.length : 0,
      };
    }),
  }),
});

export type AppRouter = typeof appRouter;
