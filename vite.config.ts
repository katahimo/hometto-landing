import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";

// VITE_DEMO_MODE=true のときは静的デモ（サーバーなし・localStorage）としてビルドする。
// Manus の実行環境向けプラグイン（ランタイム注入・JSX 位置情報）はデモでは使わない。
const isDemoMode = process.env.VITE_DEMO_MODE === "true";

/** アクセス解析（umami）の設定がない場合、index.html の読み込みタグを除く（未置換の URL への 404 を防ぐ） */
function stripUnconfiguredAnalytics(): Plugin {
  let env: Record<string, string> = {};
  return {
    name: "strip-unconfigured-analytics",
    configResolved(config) {
      env = config.env;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (env.VITE_ANALYTICS_ENDPOINT) return html;
        return html.replace(
          /\s*<script[^>]*%VITE_ANALYTICS_ENDPOINT%[^>]*><\/script>/,
          ""
        );
      },
    },
  };
}

const plugins = isDemoMode
  ? [react(), tailwindcss(), stripUnconfiguredAnalytics()]
  : [react(), tailwindcss(), jsxLocPlugin(), vitePluginManusRuntime(), stripUnconfiguredAnalytics()];

export default defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1",
    ],
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
