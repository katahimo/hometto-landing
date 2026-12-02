/**
 * デモモード用の tRPC 手続きの実装。
 * server/routers.ts と同じパス・入出力の形を、localStorage 上のデータで再現する。
 * Symbol ブロックチェーンへの記録は行わず、模擬のトランザクションハッシュを付ける。
 */
import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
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
      user: state.users.find(u => u.id === p.userId) ?? null,
    }));
}

const handlers: Record<string, Handler> = {
  // ===== system =====
  "system.health": () => ({ ok: true }),
  "system.notifyOwner": () => {
    throw new DemoProcedureError(NOT_ADMIN_ERR_MSG, "FORBIDDEN");
  },

  // ===== auth =====
  "auth.me": () => currentUser(loadState()),
  "auth.logout": () => {
    localStorage.removeItem(DEMO_USER_KEY);
    return { success: true } as const;
  },

  // ===== user =====
  "user.getProfile": () => requireUser(loadState()),
  "user.updateProfile": (input: { displayName?: string; avatarColor?: string; avatarAccessory?: string }) => {
    const state = loadState();
    const user = requireUser(state);
    Object.assign(user, input, { updatedAt: new Date() });
    saveState(state);
    return { success: true };
  },
  "user.getAllUsers": () => loadState().users,

  // ===== role =====
  "role.updateUserRole": (input: { userId: number; role: User["role"] }) => {
    const state = loadState();
    requireUser(state);
    const target = state.users.find(u => u.id === input.userId);
    if (target) target.role = input.role;
    saveState(state);
    return { success: true };
  },
  "role.assignToClass": (input: { userId: number; classId: number }) => {
    const state = loadState();
    requireUser(state);
    const target = state.users.find(u => u.id === input.userId);
    if (target) target.classId = input.classId;
    saveState(state);
    return { success: true };
  },

  // ===== praise =====
  "praise.send": (input: { toUserId: number; message?: string; stampType: string; tokenAmount?: number }) => {
    const state = loadState();
    const user = requireUser(state);
    const recipient = state.users.find(u => u.id === input.toUserId);
    if (!recipient) throw new DemoProcedureError("User not found", "NOT_FOUND");
    const tokenAmount = input.tokenAmount ?? 1;
    const praiseId = nextId(state.praises);
    state.praises.push({
      id: praiseId,
      fromUserId: user.id,
      toUserId: recipient.id,
      message: input.message ?? null,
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
  "praise.getReceived": (input: { limit?: number }) => {
    const state = loadState();
    const user = requireUser(state);
    return state.praises
      .filter(p => p.toUserId === user.id)
      .sort(byCreatedDesc)
      .slice(0, input?.limit ?? 50);
  },
  "praise.getSent": (input: { limit?: number }) => {
    const state = loadState();
    const user = requireUser(state);
    return state.praises
      .filter(p => p.fromUserId === user.id)
      .sort(byCreatedDesc)
      .slice(0, input?.limit ?? 50);
  },
  "praise.getAll": (input: { limit?: number }) =>
    [...loadState().praises].sort(byCreatedDesc).slice(0, input?.limit ?? 100),

  // ===== cooperation =====
  "cooperation.create": (input: { title: string; description?: string; requiredApprovals: number }) => {
    const state = loadState();
    const user = requireUser(state);
    const id = nextId(state.cooperations);
    state.cooperations.push({
      id,
      title: input.title,
      description: input.description ?? null,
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
  "cooperation.approve": (input: { cooperationId: number }) => {
    const state = loadState();
    const user = requireUser(state);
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
        if (member) member.tokenBalance += 5;
      }
      cooperation.blockchainTxHash = simulatedTxHash();
    }
    saveState(state);
    return { success: true, allApproved };
  },
  "cooperation.getById": (input: { id: number }) => {
    const state = loadState();
    const cooperation = state.cooperations.find(c => c.id === input.id);
    if (!cooperation) return null;
    return { ...cooperation, participants: participantsWithUser(state, cooperation.id) };
  },
  "cooperation.getUserCooperations": (input: { limit?: number }) => {
    const state = loadState();
    const user = requireUser(state);
    return state.cooperationParticipants
      .filter(p => p.userId === user.id)
      .map(participant => ({
        cooperation: state.cooperations.find(c => c.id === participant.cooperationId)!,
        participant,
      }))
      .filter(row => row.cooperation)
      .sort((a, b) => byCreatedDesc(a.cooperation, b.cooperation))
      .slice(0, input?.limit ?? 50);
  },
  "cooperation.getAll": () => [...loadState().cooperations].sort(byCreatedDesc).slice(0, 50),

  // ===== avatar =====
  "avatar.unlockItem": (input: { itemId: string }) => {
    const state = loadState();
    const user = requireUser(state);
    state.unlockedItems.push({
      id: nextId(state.unlockedItems),
      userId: user.id,
      itemId: input.itemId,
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
  "school.getAll": () => loadState().schools,
  "school.create": (input: { name: string; address?: string }) => {
    const state = loadState();
    requireUser(state);
    const id = nextId(state.schools);
    state.schools.push({ id, name: input.name, address: input.address ?? null, createdAt: new Date() });
    saveState(state);
    return { id, success: true };
  },
  "class.getBySchool": (input: { schoolId: number }) =>
    loadState().classes.filter(c => c.schoolId === input.schoolId),
  "class.create": (input: { schoolId: number; name: string; grade?: number; teacherId?: number }) => {
    const state = loadState();
    requireUser(state);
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
