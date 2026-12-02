import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { DEMO_USER_KEY } from "./config";
import { resetState } from "./store";

/**
 * デモモードで画面下部に常時表示する帯。
 * データの保存先とブロックチェーン記録が模擬であることを明示し、ユーザー切替と初期化を置く。
 */
export function DemoBanner() {
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const handleReset = async () => {
    if (!window.confirm("デモのデータを初期状態に戻します。よろしいですか？")) return;
    resetState();
    localStorage.removeItem(DEMO_USER_KEY);
    await utils.invalidate();
    window.location.href = "/";
  };

  return (
    <div
      role="note"
      className="fixed bottom-0 inset-x-0 z-[60] bg-slate-900/90 text-white text-xs backdrop-blur-sm"
    >
      <div className="container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
        <p>
          <span className="font-bold mr-2 rounded bg-amber-400 px-1.5 py-0.5 text-slate-900">
            デモ版
          </span>
          データはこのブラウザ内（localStorage）にだけ保存。ブロックチェーンへの記録は模擬。
        </p>
        <div className="flex items-center gap-3">
          <span>
            ログイン中：<span className="font-bold">{me ? me.displayName || me.name : "なし"}</span>
          </span>
          <Link href="/demo-login" className="underline hover:text-amber-300">
            ユーザー切替
          </Link>
          <button type="button" onClick={handleReset} className="underline hover:text-amber-300">
            データを初期化
          </button>
        </div>
      </div>
    </div>
  );
}
