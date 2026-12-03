/**
 * デモモードの判定。
 * VITE_DEMO_MODE=true でビルドすると、サーバー（Express + tRPC + MySQL）を使わず、
 * ブラウザの localStorage を使う静的サイトとして動作する。
 */
export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

/** デモで選択中のユーザーを保存する localStorage のキー（DemoLogin.tsx と共通） */
export const DEMO_USER_KEY = "demoUser";

/** Symbol テストネットのエクスプローラ（トップページ） */
export const SYMBOL_TESTNET_EXPLORER_URL = "https://testnet.symbol.fyi/";
