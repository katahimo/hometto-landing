// GitHub Pages 用の SPA フォールバック。
// 存在しないパス（/demo など）へ直接アクセスしたとき、Pages は 404.html を返すため、
// index.html と同じ内容を 404.html として置き、クライアント側のルーター（wouter）で画面を出す。
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] ?? "dist/public";
const index = join(outDir, "index.html");
if (!existsSync(index)) {
  console.error(`[spa-fallback] ${index} がない。先にビルドすること`);
  process.exit(1);
}
copyFileSync(index, join(outDir, "404.html"));
console.log(`[spa-fallback] ${join(outDir, "404.html")} を作成`);
