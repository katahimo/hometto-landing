/**
 * tRPC 手続きの入力スキーマと、ほめっとくん・アバターのルール。
 * server/routers.ts とデモ版（client/src/demo/handlers.ts）で共通に使い、検証内容をそろえる。
 */
import { z } from "zod";

/** 1 回のほめで送れるほめっとくんの上限 */
export const PRAISE_MAX_AMOUNT = 5;
/** 協力NFT が全員承認されたとき、参加者 1 人ずつに届くほめっとくんの数 */
export const COOPERATION_REWARD = 5;
/** 協力NFT の参加人数（必要承認数）の上限 */
export const COOPERATION_MAX_MEMBERS = 10;

/**
 * アバターアイテムと、アンロックに必要なほめっとくんの数。
 * 消費はせず「これだけ集めたら使える」しきい値として扱う（AvatarCustomizer.tsx の表示と同じ）。
 */
export const AVATAR_ITEM_COSTS = {
  none: 0,
  glasses: 10,
  star: 30,
  crown: 50,
} as const;
export type AvatarItemId = keyof typeof AVATAR_ITEM_COSTS;
export const isAvatarItemId = (id: string): id is AvatarItemId =>
  Object.prototype.hasOwnProperty.call(AVATAR_ITEM_COSTS, id);

export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];

const id = z.number().int().positive();
/** 英小文字・数字・ハイフンだけの短い識別子（色やスタンプの ID） */
const slug = (max: number) =>
  z.string().regex(/^[a-z0-9-]+$/, "invalid id").min(1).max(max);
const text = (max: number) => z.string().trim().max(max);

export const listInput = z.object({ limit: z.number().int().min(1).max(1000).optional() });

export const inputs = {
  updateProfile: z.object({
    displayName: text(30).min(1).optional(),
    avatarColor: slug(20).optional(),
    avatarAccessory: slug(50).optional(),
  }),
  updateUserRole: z.object({ userId: id, role: z.enum(ROLES) }),
  assignToClass: z.object({ userId: id, classId: id }),
  praiseSend: z.object({
    toUserId: id,
    message: text(200).optional(),
    stampType: slug(50),
    tokenAmount: z.number().int().min(1).max(PRAISE_MAX_AMOUNT).default(1),
  }),
  cooperationCreate: z.object({
    title: text(100).min(1),
    description: text(500).optional(),
    requiredApprovals: z.number().int().min(1).max(COOPERATION_MAX_MEMBERS),
  }),
  cooperationApprove: z.object({ cooperationId: id }),
  byId: z.object({ id }),
  unlockItem: z.object({ itemId: slug(50) }),
  schoolCreate: z.object({ name: text(100).min(1), address: text(200).optional() }),
  bySchool: z.object({ schoolId: id }),
  classCreate: z.object({
    schoolId: id,
    name: text(50).min(1),
    grade: z.number().int().min(1).max(12).optional(),
    teacherId: id.optional(),
  }),
};

/** 生徒・先生は自分で選べる。管理者への変更と他人のロール変更は管理者だけ */
export function canChangeRole(actor: { id: number; role: Role }, targetUserId: number, role: Role) {
  if (actor.role === "admin") return true;
  return actor.id === targetUserId && role !== "admin";
}

export const isStaff = (role: Role) => role === "teacher" || role === "admin";
