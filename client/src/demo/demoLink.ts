/**
 * デモモード用の tRPC 終端リンク。
 * httpBatchLink の代わりに使い、/api/trpc へ通信せずブラウザ内の handlers で応答する。
 */
import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { AppRouter } from "../../../server/routers";
import { DemoProcedureError, runDemoProcedure } from "./handlers";

const JSON_RPC_CODES: Record<DemoProcedureError["code"], number> = {
  BAD_REQUEST: -32600,
  UNAUTHORIZED: -32001,
  FORBIDDEN: -32003,
  NOT_FOUND: -32004,
};
const HTTP_STATUS: Record<DemoProcedureError["code"], number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
};

function toClientError(error: unknown, path: string) {
  if (error instanceof DemoProcedureError) {
    // サーバーの tRPC エラー応答と同じ形にして、main.tsx・useAuth の判定（message・data.code）を共通化する
    return TRPCClientError.from<AppRouter>({
      error: {
        message: error.message,
        code: JSON_RPC_CODES[error.code],
        data: { code: error.code, httpStatus: HTTP_STATUS[error.code], path },
      },
    });
  }
  return TRPCClientError.from<AppRouter>(
    error instanceof Error ? error : new Error(String(error))
  );
}

/** 通信の待ち時間を模擬する（ローディング表示とボタンの無効化を確認できるようにする） */
const LATENCY_MS = { query: 80, mutation: 300, subscription: 0 } as const;

export const demoLink: TRPCLink<AppRouter> = () => {
  return ({ op }) =>
    observable(observer => {
      let cancelled = false;
      const timer = setTimeout(async () => {
        try {
          const data = await runDemoProcedure(op.path, op.input);
          if (cancelled) return;
          observer.next({ result: { type: "data", data } });
          observer.complete();
        } catch (error) {
          if (cancelled) return;
          observer.error(toClientError(error, op.path));
        }
      }, LATENCY_MS[op.type]);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    });
};
