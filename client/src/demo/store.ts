/**
 * デモモード用のデータストア。
 * サーバー側の MySQL（drizzle/schema.ts）と同じ形のレコードを localStorage に保存する。
 * 秘密鍵は保持しない。ブロックチェーンのトランザクションハッシュは模擬値。
 */
import type {
  Class,
  Cooperation,
  CooperationParticipant,
  Praise,
  School,
  UnlockedItem,
  User,
} from "../../../drizzle/schema";

const STORAGE_KEY = "hometto-demo-db";
/** シードデータの形を変えたら上げる。古いデータは破棄して再生成する */
const SCHEMA_VERSION = 1;

export type DemoState = {
  version: number;
  users: User[];
  praises: Praise[];
  cooperations: Cooperation[];
  cooperationParticipants: CooperationParticipant[];
  unlockedItems: UnlockedItem[];
  schools: School[];
  classes: Class[];
};

const DATE_KEYS = new Set([
  "createdAt",
  "updatedAt",
  "lastSignedIn",
  "approvedAt",
  "unlockedAt",
]);

/** Symbol のトランザクションハッシュと同じ形式（16 進 64 桁・大文字）の模擬値 */
export function simulatedTxHash(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/** Symbol テストネットのアドレス形式（T で始まる 39 文字）の模擬値 */
function simulatedAddress(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = new Uint8Array(38);
  crypto.getRandomValues(bytes);
  return "T" + Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}

function daysAgo(days: number, hour = 10): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

type SeedUser = {
  openId: string;
  displayName: string;
  role: User["role"];
  avatarColor: string;
  email: string;
};

const SEED_USERS: SeedUser[] = [
  { openId: "demo-user-1", displayName: "太郎", role: "student", avatarColor: "blue", email: "taro@hometto.demo" },
  { openId: "demo-user-2", displayName: "花子", role: "student", avatarColor: "pink", email: "hanako@hometto.demo" },
  { openId: "demo-user-3", displayName: "次郎", role: "student", avatarColor: "green", email: "jiro@hometto.demo" },
  { openId: "demo-user-4", displayName: "美咲", role: "student", avatarColor: "purple", email: "misaki@hometto.demo" },
  { openId: "demo-user-5", displayName: "健太", role: "student", avatarColor: "orange", email: "kenta@hometto.demo" },
  { openId: "demo-teacher-1", displayName: "山田先生", role: "teacher", avatarColor: "red", email: "yamada@hometto.demo" },
  { openId: "demo-admin-1", displayName: "校長先生", role: "admin", avatarColor: "purple", email: "principal@hometto.demo" },
];

/** [送信者 index, 受信者 index, スタンプ, 何日前] */
const SEED_PRAISES: Array<[number, number, string, number]> = [
  [0, 1, "help", 62],
  [1, 2, "idea", 58],
  [5, 0, "try", 55],
  [2, 3, "kind", 41],
  [3, 4, "help", 37],
  [4, 0, "kind", 33],
  [5, 3, "idea", 30],
  [1, 0, "try", 21],
  [0, 4, "idea", 14],
  [3, 1, "kind", 9],
  [2, 0, "help", 5],
  [5, 2, "try", 3],
  [4, 1, "help", 2],
  [0, 3, "kind", 1],
];

const STAMP_LABELS: Record<string, string> = {
  help: "てつだってくれた",
  idea: "ナイスアイデア",
  kind: "やさしいね",
  try: "がんばった",
};

/** [タイトル, 説明, 参加者 index, 承認済み人数, 何日前] */
const SEED_COOPERATIONS: Array<[string, string, number[], number, number]> = [
  ["クラス掃除プロジェクト", "教室の大掃除を協力して完成させた", [0, 1, 2], 3, 45],
  ["運動会のリレー", "4人でバトンをつないで完走した", [0, 1, 3, 4], 4, 20],
  ["理科実験 成功記念", "みんなで協力して実験を成功させよう", [1, 2, 3, 4], 2, 2],
];

export function createSeedState(): DemoState {
  const now = new Date();
  const school: School = {
    id: 1,
    name: "ほめっと小学校（デモ）",
    address: "東京都（架空）",
    createdAt: daysAgo(90),
  };
  const klass: Class = {
    id: 1,
    schoolId: 1,
    name: "2年3組",
    grade: 2,
    teacherId: 6,
    createdAt: daysAgo(90),
  };

  const users: User[] = SEED_USERS.map((u, i) => ({
    id: i + 1,
    openId: u.openId,
    name: u.displayName,
    email: u.email,
    loginMethod: "demo",
    role: u.role,
    createdAt: daysAgo(90),
    updatedAt: now,
    lastSignedIn: now,
    displayName: u.displayName,
    avatarColor: u.avatarColor,
    avatarAccessory: "none",
    tokenBalance: 0,
    schoolId: 1,
    classId: u.role === "admin" ? null : 1,
    symbolPrivateKey: null,
    symbolPublicKey: null,
    symbolAddress: simulatedAddress(),
  }));

  const praises: Praise[] = SEED_PRAISES.map(([from, to, stamp, ago], i) => {
    users[to].tokenBalance += 1;
    return {
      id: i + 1,
      fromUserId: users[from].id,
      toUserId: users[to].id,
      message: STAMP_LABELS[stamp],
      stampType: stamp,
      tokenAmount: 1,
      createdAt: daysAgo(ago, 9 + (i % 6)),
      blockchainTxHash: simulatedTxHash(),
    };
  });

  const cooperations: Cooperation[] = [];
  const cooperationParticipants: CooperationParticipant[] = [];
  SEED_COOPERATIONS.forEach(([title, description, members, approved, ago], i) => {
    const id = i + 1;
    const completed = approved >= members.length;
    cooperations.push({
      id,
      title,
      description,
      requiredApprovals: members.length,
      currentApprovals: approved,
      createdAt: daysAgo(ago),
      blockchainTxHash: completed ? simulatedTxHash() : null,
    });
    members.forEach((m, j) => {
      cooperationParticipants.push({
        id: cooperationParticipants.length + 1,
        cooperationId: id,
        userId: users[m].id,
        approved: j < approved ? 1 : 0,
        approvedAt: j < approved ? daysAgo(ago, 11 + j) : null,
      });
      if (completed) users[m].tokenBalance += 5;
    });
  });

  const unlockedItems: UnlockedItem[] = [
    { id: 1, userId: 1, itemId: "glasses", unlockedAt: daysAgo(10) },
    { id: 2, userId: 2, itemId: "glasses", unlockedAt: daysAgo(8) },
  ];

  return {
    version: SCHEMA_VERSION,
    users,
    praises,
    cooperations,
    cooperationParticipants,
    unlockedItems,
    schools: [school],
    classes: [klass],
  };
}

function reviver(key: string, value: unknown) {
  if (DATE_KEYS.has(key) && typeof value === "string") {
    return new Date(value);
  }
  return value;
}

let cache: DemoState | null = null;

export function loadState(): DemoState {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw, reviver) as DemoState;
      if (parsed.version === SCHEMA_VERSION) {
        cache = parsed;
        return parsed;
      }
    }
  } catch (error) {
    console.warn("[Demo] Failed to load state, reseeding", error);
  }
  cache = createSeedState();
  saveState(cache);
  return cache;
}

export function saveState(state: DemoState) {
  cache = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("[Demo] Failed to save state", error);
  }
}

/** デモデータを初期状態に戻す */
export function resetState() {
  cache = null;
  localStorage.removeItem(STORAGE_KEY);
  loadState();
}

export function nextId(rows: Array<{ id: number }>): number {
  return rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
}
