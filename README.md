# RED THREAD — 矛盾を繋ぐ、周回型・捜査ボード推理

**▶ 遊ぶ: https://hiroaki3706-art.github.io/red-thread/**

毎回論理生成される事件の「矛盾」をコルクボード上で赤い糸で結び、真犯人を追い詰める周回型・論理推理ローグライト。

## 特徴
- **自動生成の事件**：アリバイの嘘、偽造された提出証拠、共犯者の偽証、無実の人の隠し事を、事件番号（シード）ごとに組み立てます。
- **整合性テスト**：正解の組は食い違い、本当のことを述べるカード同士は食い違わないことを、事件ごとに2,000通りのシードで検査します。
- **コルクボードUI**：ピンからドラッグ（または2枚を順にクリック）で赤い糸を結びます。カードの移動と付箋メモも使えます。
- **最終対決と自白**：決め手を暴いて告発すると、犯人の反論を崩す証拠を突きつける対決になります。勝つと動機を自白し、推理の精度がS〜Cで評価されます。
- **黒幕**：自白を引き出すたびに手がかりが増え、5事件の後に12人から黒幕を推理します（`src/logic/mastermind.ts`）。
- **紛らわしいカード**：怪しく見えても何とも矛盾しないカードが混ざります（`src/logic/decoys.ts`）。
- **本日の特別事件と9種の実績**：日付ごとに共通の事件に挑戦できます。過去7日分も遊べます。
- **共有**：結果をXに投稿でき、通常の捜査は同じ事件番号の挑戦状リンクになります。
- **日本語・英語**：ブラウザの言語で自動的に選び、タイトル画面で切り替えられます（`?lang=en`）。文章は `t('日本語', 'English')` の組で書きます。

## 公開

`main` ブランチにpushすると、テスト・Lint・ビルドを通ったものがGitHub Pagesへ自動で公開されます。

## 収益化の設定

- **支援ボタン**：GitHubの Settings → Secrets and variables → Actions → Variables に `SUPPORT_URL`（支援ページの `https://` URL）を追加し、デプロイをやり直すと、タイトルとクリア画面に表示されます。未設定なら何も出ません。
- **itch.io**：`npm run build:itch` でZIPを作り、`marketing/itch-page.md` の内容で出品します。ZIP版に支援ボタンを入れる場合は `VITE_SUPPORT_URL=https://... npm run build:itch`。
- **公開URLを変える場合**：`VITE_PLAY_URL` を指定し、`index.html` の `og:url` と `og:image` も書き換えます。

## ローカル開発・ビルド

```bash
npm install
npm run dev          # 開発サーバー起動
npm test             # 事件生成とゲームルールのテスト
npm run lint         # 静的解析
npm run build        # 型チェック + 本番ビルド (dist/)
npm run build:itch   # itch.io 配布用 ZIP 生成 (release/red-thread-itch.zip)
```

## Steam / デスクトップ版 (Tauri) ビルド手順

1. Rust (`rustup`) をインストール: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
2. Tauri CLI を追加して初期化:
   ```bash
   npm install -D @tauri-apps/cli
   npx tauri init --app-name "RED THREAD" --window-title "RED THREAD" --frontend-dist "../dist" --dev-url "http://localhost:5173"
   ```
3. ビルド: `npx tauri build`（macOS `.app`/`.dmg`・Windows `.exe`/`.msi` を生成）
4. Steamworks SDK 連携は `steamworks-rs` クレートを Tauri バックエンドに追加し、`src/controller.ts` の `unlock` から IPC 呼び出しするだけで Steam 実績へ 1:1 接続可能。

## ソース構成

| 場所 | 役割 |
|---|---|
| `src/logic/` | 事件のパターン、食い違い判定、ゲームルール（画面に依存しない） |
| `src/caseGen.ts` | 事件の組み立てとカード配置 |
| `src/controller.ts` | 操作を受けて状態・保存・画面を更新 |
| `src/views/` | 画面のHTMLと赤い糸の描画 |
| `src/ui/` | クリック、キー、ドラッグ、通知 |
| `src/storage.ts` | ブラウザへの保存 |
