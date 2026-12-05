import { beforeEach, describe, expect, it, vi } from "vitest";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import { appRouter } from "../../../server/routers";
import { DEMO_USER_KEY } from "./config";
import { DemoProcedureError, demoProcedurePaths, runDemoProcedure } from "./handlers";
import { resetState } from "./store";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: key => map.get(key) ?? null,
    key: index => Array.from(map.keys())[index] ?? null,
    removeItem: key => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value)),
  };
}

function loginAs(openId: string) {
  localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ openId }));
}

const call = <T = any>(path: string, input?: unknown) =>
  runDemoProcedure(path, input) as Promise<T>;

beforeEach(() => {
  vi.stubGlobal("localStorage", createMemoryStorage());
  resetState();
});

describe("demo handlers", () => {
  it("server/routers.ts の全手続きにデモ実装がある", () => {
    const serverPaths = Object.keys(appRouter._def.procedures).sort();
    expect(demoProcedurePaths().sort()).toEqual(serverPaths);
  });

  it("未ログインで保護された手続きを呼ぶと UNAUTHORIZED になる", async () => {
    expect(await call("auth.me")).toBeNull();
    await expect(call("user.getProfile")).rejects.toMatchObject({
      message: UNAUTHED_ERR_MSG,
      code: "UNAUTHORIZED",
    });
    await expect(call("user.getProfile")).rejects.toBeInstanceOf(DemoProcedureError);
  });

  it("ほめっとくんを送ると受信者の残高と履歴が増え、模擬ハッシュが付く", async () => {
    loginAs("demo-user-1");
    const users = await call<any[]>("user.getAllUsers");
    const hanako = users.find(u => u.displayName === "花子");
    const before = hanako.tokenBalance;

    const result = await call("praise.send", { toUserId: hanako.id, stampType: "kind", message: "やさしいね", tokenAmount: 1 });
    expect(result).toMatchObject({ success: true });

    const after = (await call<any[]>("user.getAllUsers")).find(u => u.id === hanako.id);
    expect(after.tokenBalance).toBe(before + 1);

    const latest = (await call<any[]>("praise.getAll", { limit: 1 }))[0];
    expect(latest).toMatchObject({ fromUserId: 1, toUserId: hanako.id, stampType: "kind" });
    expect(latest.blockchainTxHash).toMatch(/^[0-9A-F]{64}$/);
    expect(latest.createdAt).toBeInstanceOf(Date);
  });

  it("きずなっぴは本人の承認で残りのメンバーの承認が模擬され、全員に ほめっとくんが 5こ付く", async () => {
    loginAs("demo-user-1");
    const { id } = await call<{ id: number }>("cooperation.create", { title: "テスト", requiredApprovals: 4 });
    const created = await call<any>("cooperation.getById", { id });
    expect(created.participants).toHaveLength(4);
    const balances = new Map((await call<any[]>("user.getAllUsers")).map(u => [u.id, u.tokenBalance]));

    const approved = await call<any>("cooperation.approve", { cooperationId: id });
    expect(approved).toEqual({ success: true, allApproved: true });

    const done = await call<any>("cooperation.getById", { id });
    expect(done.currentApprovals).toBe(4);
    expect(done.blockchainTxHash).toMatch(/^[0-9A-F]{64}$/);
    const users = await call<any[]>("user.getAllUsers");
    for (const p of done.participants) {
      expect(users.find(u => u.id === p.userId).tokenBalance).toBe(balances.get(p.userId)! + 5);
    }
  });

  it("メンバー以外はきずなっぴを承認できない", async () => {
    loginAs("demo-teacher-1");
    await expect(call("cooperation.approve", { cooperationId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("ユーザー一覧に秘密鍵・メール・openId を含めない", async () => {
    loginAs("demo-user-1");
    const users = await call<any[]>("user.getAllUsers");
    for (const u of users) {
      expect(u).not.toHaveProperty("symbolPrivateKey");
      expect(u).not.toHaveProperty("email");
      expect(u).not.toHaveProperty("openId");
    }
    expect(await call("auth.me")).not.toHaveProperty("symbolPrivateKey");
  });

  it("自分には送れず、送れる数には上限がある", async () => {
    loginAs("demo-user-1");
    await expect(call("praise.send", { toUserId: 1, stampType: "kind" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(call("praise.send", { toUserId: 2, stampType: "kind", tokenAmount: 1000 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(call("praise.send", { toUserId: 2, stampType: "kind", tokenAmount: -5 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("生徒は自分を管理者にできず、学校も作れない", async () => {
    loginAs("demo-user-1");
    await expect(call("role.updateUserRole", { userId: 1, role: "admin" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(call("school.create", { name: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await call("role.updateUserRole", { userId: 1, role: "teacher" })).toEqual({ success: true });
  });

  it("ほめっとくんが足りないアイテムはアンロックできない", async () => {
    loginAs("demo-user-1");
    const me = await call<any>("auth.me");
    expect(me.tokenBalance).toBeLessThan(50);
    await expect(call("avatar.unlockItem", { itemId: "crown" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(call("avatar.unlockItem", { itemId: "unknown" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
