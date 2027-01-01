/**
 * クライアントへ返すユーザー情報の形。
 * Symbol の秘密鍵は絶対に返さない。他人の情報はメールや openId も外す。
 */
import type { User } from "../drizzle/schema";

/** 本人向け（auth.me / user.getProfile） */
export type SelfUser = Omit<User, "symbolPrivateKey">;
export function toSelfUser(user: User): SelfUser {
  const { symbolPrivateKey: _secret, ...rest } = user;
  return rest;
}

/** 他人向け（一覧・きずなっぴ の参加者など） */
export type PublicUser = Pick<
  User,
  | "id"
  | "name"
  | "displayName"
  | "role"
  | "avatarColor"
  | "avatarAccessory"
  | "tokenBalance"
  | "schoolId"
  | "classId"
  | "symbolAddress"
  | "createdAt"
>;
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    displayName: user.displayName,
    role: user.role,
    avatarColor: user.avatarColor,
    avatarAccessory: user.avatarAccessory,
    tokenBalance: user.tokenBalance,
    schoolId: user.schoolId,
    classId: user.classId,
    symbolAddress: user.symbolAddress,
    createdAt: user.createdAt,
  };
}
