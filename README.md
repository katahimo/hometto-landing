# Hometto Landing (Project Kizuna Chain)

## プロジェクト概要 (Project Overview)

**Hometto**は、小学校・中学校の児童・生徒を対象としたブロックチェーン技術を活用した教育支援アプリケーションです。
主に以下の2つのチェーン（機能）を統合した「Kizuna Chain（絆チェーン）」として機能します。

1.  **Praise Chain (ほめチェーン)**:
    *   良い行動に対する正の強化を行う仕組み。
    *   先生や保護者が児童に「ほめっとくん」を送ることで、モチベーションを向上させます。
    *   貯まったほめっとくんでアバターアイテムなどをアンロックできるゲーミフィケーション要素を含みます。

2.  **Cooperation Chain (協力チェーン)**:
    *   共同作業や協力プレイの達成を記録する仕組み。
    *   グループでのミッション達成時に「きずなっぴ」を生み出しし、チームワークを可視化します。

## 技術スタック (Tech Stack)

このプロジェクトは、最新のWeb標準技術とTypeScriptを全面的に採用したモダンな構成になっています。

### Frontend
*   **Framework**: [React](https://react.dev/) (v19)
*   **Build Tool**: [Vite](https://vitejs.dev/)
*   **Styling**: [TailwindCSS](https://tailwindcss.com/) (v4), [Tailwind Animate](https://github.com/jamiebuilds/tailwindcss-animate)
*   **UI Components**: [Radix UI](https://www.radix-ui.com/) (Primitives), [Lucide React](https://lucide.dev/) (Icons)
*   **State Management**: [TanStack Query](https://tanstack.com/query/latest) (via tRPC)
*   **Forms**: [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/)
*   **Animation**: [Framer Motion](https://www.framer.com/motion/)
*   **Internationalization**: [i18next](https://www.i18next.com/)

### Backend
*   **Runtime**: [Node.js](https://nodejs.org/)
*   **Server**: [Express](https://expressjs.com/)
*   **API**: [tRPC](https://trpc.io/) (Type-safe API between client & server)
*   **Database ORM**: [Drizzle ORM](https://orm.drizzle.team/)
*   **Database**: MySQL (via `mysql2` driver)

### Blockchain (Planned)
*   **Network**: Symbol Blockchain (Testnet)
*   **SDK**: Symbol SDK v3 (JavaScript/TypeScript)
*   **Features**: Hometto-kun (praise) transactions, On-chain data recording, Kizunappi (cooperation record) issuance

## プロジェクト構造 (Project Structure)

```
/
├── client/                 # フロントエンドのソースコード
│   ├── public/             # 静的ファイル
│   └── src/                # Reactコンポーネント、ページ、フック
├── server/                 # バックエンドのソースコード
│   ├── _core/              # サーバーエントリーポイント (Express, Vite middleware)
│   ├── db.ts               # データベーススキーマ定義 (Drizzle)
│   └── routers.ts          # tRPCルーター定義
├── shared/                 # フロントエンド・バックエンド共通の型定義
├── drizzle/                # データベースマイグレーションファイル
└── ...設定ファイル群
```

## 機能一覧 (Features)

### 実装済み (Implemented)
*   **ロール別ダッシュボード**:
    *   👨‍🏫 **Teacher**: クラス全体の統計、個別の生徒データ確認、ほめっとくん付与。
    *   👨‍👩‍👧 **Parent**: 子供の成長記録確認。
    *   👧 **Student**: アバターカスタマイズ、獲得ほめっとくん確認、協力ミッション。
    *   🛠 **Admin**: 学校・クラス管理、全体統計。
*   **リアルタイム通知**: PWA/Service Workerを利用したプッシュ通知。
*   **データエクスポート**: 成長記録のPDF/CSV出力。
*   **多言語対応**: 日本語/英語の切り替え。
*   **PWA対応**: オフライン動作、ホーム画面への追加。

### 開発中/計画中 (Roadmap)
*   Let's Encrypt / HTTPS対応
*   **Symbolブロックチェーン統合**:
    *   ほめっとくん送信のオンチェーン記録。
    *   きずなっぴ（協力のしるし）のオンチェーン記録。
    *   トランザクション履歴の可視化。

## セットアップと実行 (Setup & Run)

### 前提条件 (Prerequisites)
*   Node.js (v20以上推奨)
*   pnpm (推奨パッケージマネージャー)

### インストール (Installation)
```bash
pnpm install
```

### データベースセットアップ (Database Setup)
データベーススキーマを反映させます（開発用SQLite/MySQL設定に基づく）。
```bash
pnpm run db:push
```

### 開発サーバー起動 (Start Development Server)
フロントエンドとバックエンドを同時に起動します。
```bash
pnpm run dev
```
ブラウザで `http://localhost:3000` (または空いているポート) にアクセスしてください。

### プロダクションビルド (Build for Production)
```bash
pnpm run build
pnpm start
```

## 静的デモ版 (Demo Mode)

サーバー（Express + tRPC + MySQL）と Manus の OAuth を使わずに、ブラウザだけで動くデモ版をビルドできる。ポートフォリオからの公開用。

- 有効化：環境変数 `VITE_DEMO_MODE=true` でビルドする
- データ：`localStorage` に保存する。初回アクセス時に架空の学校・クラス・ユーザー（生徒 5 名・先生・管理者）と記録を生成する
- 認証：Manus OAuth の代わりに `/demo-login` でデモユーザーを選ぶ
- Symbol ブロックチェーン：テストネットへ送信しない。模擬のトランザクションハッシュを記録する
- 画面下部の帯から、ユーザー切替とデータの初期化ができる
- 実装：`client/src/demo/`（tRPC の終端リンクを差し替え、`server/routers.ts` と同じ手続きをブラウザ内で処理する）

```bash
pnpm dev:demo       # 開発サーバー（http://localhost:5173）
pnpm build:demo     # dist/public に出力。404.html（SPA フォールバック）も作る
pnpm preview:demo   # ビルド結果の確認（http://localhost:4173）
```

GitHub Pages への公開は `.github/workflows/pages.yml`（main への push で実行）。
