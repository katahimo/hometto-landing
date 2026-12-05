/**
 * デモモード用の tRPC 手続きの実装。
 * server/routers.ts と同じパス・入出力の形を、localStorage 上のデータで再現する。
 * Symbol ブロックチェーンへの記録は行わず、模擬のトランザクションハッシュを付ける。
 */
import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
import {
  AVATAR_ITEM_COSTS,
  COOPERATION_REWARD,
  canChangeRole,
  inputs,
  isAvatarItemId,
  isStaff,
  listInput,
} from "@shared/schemas";
import { toPublicUser, toSelfUser } from "@shared/userView";
import type { z } from "zod";
import type { User } from "../../../drizzle/schema";
import { DEMO_USER_KEY } from "./config";
import { loadState, nextId, saveState, simulatedTxHash, type DemoState } from "./store";

export class DemoProcedureError extends Error {
  constructor(
    message: string,
    readonly code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "BAD_REQUEST"
  ) {
    super(message);
  }
}

type Handler = (input: any) => unknown;

/** サーバーと同じスキーマで入力を検証する（不正な入力は BAD_REQUEST） */
function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    throw new DemoProcedureError(result.error.issues[0]?.message ?? "Invalid input", "BAD_REQUEST");
  }
  return result.data;
}

function currentUser(state: DemoState): User | null {
  try {
    const raw = localStorage.getItem(DEMO_USER_KEY);
    if (!raw) return null;
    const { openId } = JSON.parse(raw) as { openId?: string };
    return state.users.find(u => u.openId === openId) ?? null;
  } catch {
    return null;
  }
}

/** protectedProcedure 相当 */
function requireUser(state: DemoState): User {
  const user = currentUser(state);
  if (!user) throw new DemoProcedureError(UNAUTHED_ERR_MSG, "UNAUTHORIZED");
  return user;
}

/** staffProcedure 相当（先生・管理者） */
function requireStaff(state: DemoState): User {
  const user = requireUser(state);
  if (!isStaff(user.role)) throw new DemoProcedureError(NOT_ADMIN_ERR_MSG, "FORBIDDEN");
  return user;
}

const byCreatedDesc = <T extends { createdAt: Date }>(a: T, b: T) =>
  b.createdAt.getTime() - a.createdAt.getTime();

function participantsWithUser(state: DemoState, cooperationId: number) {
  return state.cooperationParticipants
    .filter(p => p.cooperationId === cooperationId)
    .map(p => ({
      id: p.id,
      cooperationId: p.cooperationId,
      userId: p.userId,
      approved: p.approved,
      approvedAt: p.approvedAt,
      user: (u => (u ? toPublicUser(u) : null))(state.users.find(u => u.id === p.userId)),
    }));
}

const handlers: Record<string, Handler> = {
  // ===== system =====
  "system.health": () => ({ ok: true }),
  "system.notifyOwner": () => {
    throw new DemoProcedureError(NOT_ADMIN_ERR_MSG, "FORBIDDEN");
  },

  // ===== auth =====
  "auth.me": () => {
    const user = currentUser(loadState());
    return user ? toSelfUser(user) : null;
  },
  "auth.logout": () => {
    localStorage.removeItem(DEMO_USER_KEY);
    return { success: true } as const;
  },

  // ===== user =====
  "user.getProfile": () => toSelfUser(requireUser(loadState())),
  "user.updateProfile": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(inputs.updateProfile, raw);
    const accessory = input.avatarAccessory;
    if (
      accessory &&
      accessory !== "none" &&
      !state.unlockedItems.some(i => i.userId === user.id && i.itemId === accessory)
    ) {
      throw new DemoProcedureError("まだアンロックしていないアイテムです", "FORBIDDEN");
    }
    Object.assign(user, input, { updatedAt: new Date() });
    saveState(state);
    return { success: true };
  },
  "user.getAllUsers": () => loadState().users.map(toPublicUser),

  // ===== role =====
  "role.updateUserRole": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(inputs.updateUserRole, raw);
    if (!canChangeRole(user, input.userId, input.role)) {
      throw new DemoProcedureError("このロールは管理者だけが設定できます", "FORBIDDEN");
    }
    const target = state.users.find(u => u.id === input.userId);
    if (target) target.role = input.role;
    saveState(state);
    return { success: true };
  },
  "role.assignToClass": raw => {
    const state = loadState();
    requireStaff(state);
    const input = parse(inputs.assignToClass, raw);
    if (!state.classes.some(c => c.id === input.classId)) {
      throw new DemoProcedureError("Class not found", "NOT_FOUND");
    }
    const target = state.users.find(u => u.id === input.userId);
    if (target) target.classId = input.classId;
    saveState(state);
    return { success: true };
  },

  // ===== praise =====
  "praise.send": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(inputs.praiseSend, raw);
    if (input.toUserId === user.id) {
      throw new DemoProcedureError("自分にはほめっとくんを送れません", "BAD_REQUEST");
    }
    const recipient = state.users.find(u => u.id === input.toUserId);
    if (!recipient) throw new DemoProcedureError("User not found", "NOT_FOUND");
    const tokenAmount = input.tokenAmount;
    const praiseId = nextId(state.praises);
    state.praises.push({
      id: praiseId,
      fromUserId: user.id,
      toUserId: recipient.id,
      message: input.message || null,
      stampType: input.stampType,
      tokenAmount,
      createdAt: new Date(),
      // デモではテストネットに送信せず、模擬ハッシュを記録する
      blockchainTxHash: simulatedTxHash(),
    });
    recipient.tokenBalance += tokenAmount;
    saveState(state);
    return { success: true, praiseId };
  },
  "praise.getReceived": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(listInput, raw);
    return state.praises
      .filter(p => p.toUserId === user.id)
      .sort(byCreatedDesc)
      .slice(0, input.limit ?? 50);
  },
  "praise.getSent": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(listInput, raw);
    return state.praises
      .filter(p => p.fromUserId === user.id)
      .sort(byCreatedDesc)
      .slice(0, input.limit ?? 50);
  },
  "praise.getAll": raw => {
    const state = loadState();
    requireUser(state);
    const input = parse(listInput, raw);
    return [...state.praises].sort(byCreatedDesc).slice(0, input.limit ?? 100);
  },

  // ===== cooperation =====
  "cooperation.create": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(inputs.cooperationCreate, raw);
    const id = nextId(state.cooperations);
    state.cooperations.push({
      id,
      title: input.title,
      description: input.description || null,
      requiredApprovals: input.requiredApprovals,
      currentApprovals: 0,
      createdAt: new Date(),
      blockchainTxHash: null,
    });
    // 作成者と同じクラスの生徒を必要人数まで参加者に加える（サーバー版は作成者のみ）
    const classmates = state.users.filter(
      u => u.id !== user.id && u.role === "student" && u.classId === user.classId
    );
    const members = [user, ...classmates].slice(0, input.requiredApprovals);
    for (const member of members) {
      state.cooperationParticipants.push({
        id: nextId(state.cooperationParticipants),
        cooperationId: id,
        userId: member.id,
        approved: 0,
        approvedAt: null,
      });
    }
    saveState(state);
    return { id, success: true };
  },
  "cooperation.approve": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(inputs.cooperationApprove, raw);
    const cooperation = state.cooperations.find(c => c.id === input.cooperationId);
    if (!cooperation) throw new DemoProcedureError("Cooperation record not found", "NOT_FOUND");
    const participants = state.cooperationParticipants.filter(
      p => p.cooperationId === cooperation.id
    );
    const self = participants.find(p => p.userId === user.id);
    if (!self) {
      throw new DemoProcedureError(
        "この協力NFTのメンバーではありません。参加メンバーのユーザーに切り替えてください",
        "FORBIDDEN"
      );
    }
    if (self.approved) return { success: true, allApproved: false };

    // 本人の承認に続けて、ほかのメンバーの承認を模擬する（デモを 1 人で最後まで確認できるようにする）
    const now = Date.now();
    const pending = [self, ...participants.filter(p => p !== self && !p.approved)];
    pending.forEach((p, i) => {
      p.approved = 1;
      p.approvedAt = new Date(now + i * 1000);
    });
    cooperation.currentApprovals = Math.min(
      cooperation.requiredApprovals,
      cooperation.currentApprovals + pending.length
    );
    const allApproved = cooperation.currentApprovals >= cooperation.requiredApprovals;
    if (allApproved) {
      for (const p of participants) {
        const member = state.users.find(u => u.id === p.userId);
        if (member) member.tokenBalance += COOPERATION_REWARD;
      }
      cooperation.blockchainTxHash = simulatedTxHash();
    }
    saveState(state);
    return { success: true, allApproved };
  },
  "cooperation.getById": raw => {
    const state = loadState();
    requireUser(state);
    const input = parse(inputs.byId, raw);
    const cooperation = state.cooperations.find(c => c.id === input.id);
    if (!cooperation) return null;
    return { ...cooperation, participants: participantsWithUser(state, cooperation.id) };
  },
  "cooperation.getUserCooperations": raw => {
    const state = loadState();
    const user = requireUser(state);
    const input = parse(listInput, raw);
    return state.cooperationParticipants
      .filter(p => p.userId === user.id)
      .map(participant => ({
        cooperation: state.cooperations.find(c => c.id === participant.cooperationId)!,
        participant,
      }))
      .filter(row => row.cooperation)
      .sort((a, b) => byCreatedDesc(a.cooperation, b.cooperation))
      .slice(0, input.limit ?? 50);
  },
  "cooperation.getAll": () => {
    const state = loadState();
    requireUser(state);
    return [...state.cooperations].sort(byCreatedDesc).slice(0, 50);
  },

  // ===== avatar =====
  "avatar.unlockItem": raw => {
    const state = loadState();
    const user = requireUser(state);
    const { itemId } = parse(inputs.unlockItem, raw);
    if (!isAvatarItemId(itemId)) throw new DemoProcedureError("Item not found", "NOT_FOUND");
    if (user.tokenBalance < AVATAR_ITEM_COSTS[itemId]) {
      throw new DemoProcedureError("ほめっとくんが足りません", "FORBIDDEN");
    }
    if (state.unlockedItems.some(i => i.userId === user.id && i.itemId === itemId)) {
      return { success: true };
    }
    state.unlockedItems.push({
      id: nextId(state.unlockedItems),
      userId: user.id,
      itemId,
      unlockedAt: new Date(),
    });
    saveState(state);
    return { success: true };
  },
  "avatar.getUnlockedItems": () => {
    const state = loadState();
    const user = requireUser(state);
    return state.unlockedItems.filter(i => i.userId === user.id);
  },

  // ===== school / class =====
  "school.getAll": () => {
    const state = loadState();
    requireUser(state);
    return state.schools;
  },
  "school.create": raw => {
    const state = loadState();
    requireStaff(state);
    const input = parse(inputs.schoolCreate, raw);
    const id = nextId(state.schools);
    state.schools.push({ id, name: input.name, address: input.address || null, createdAt: new Date() });
    saveState(state);
    return { id, success: true };
  },
  "class.getBySchool": raw => {
    const state = loadState();
    requireUser(state);
    const input = parse(inputs.bySchool, raw);
    return state.classes.filter(c => c.schoolId === input.schoolId);
  },
  "class.create": raw => {
    const state = loadState();
    requireStaff(state);
    const input = parse(inputs.classCreate, raw);
    const id = nextId(state.classes);
    state.classes.push({
      id,
      schoolId: input.schoolId,
      name: input.name,
      grade: input.grade ?? null,
      teacherId: input.teacherId ?? null,
      createdAt: new Date(),
    });
    saveState(state);
    return { id, success: true };
  },

  // ===== stats =====
  "stats.getOverview": () => {
    const state = loadState();
    requireUser(state);
    const totalUsers = state.users.length;
    const totalPraises = state.praises.length;
    return {
      totalUsers,
      totalPraises,
      totalCooperations: state.cooperations.length,
      averagePraisesPerUser: totalUsers > 0 ? totalPraises / totalUsers : 0,
    };
  },
};

/** 実装済みの手続きのパス（server/routers.ts との対応をテストで確認する） */
export const demoProcedurePaths = (): string[] => Object.keys(handlers);

export async function runDemoProcedure(path: string, input: unknown): Promise<unknown> {
  const handler = handlers[path];
  if (!handler) {
    throw new DemoProcedureError(`No demo handler for "${path}"`, "NOT_FOUND");
  }
  // structuredClone で返し、呼び出し側がストアのオブジェクトを直接書き換えないようにする
  return structuredClone(await handler(input));
}
