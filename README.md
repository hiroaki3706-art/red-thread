# RED THREAD — 矛盾を繋ぐ、周回型・捜査ボード推理

毎回論理生成される事件の「矛盾」をコルクボード上で赤い糸で結び、真犯人を追い詰める周回型・論理推理ローグライト。

## 特徴
- **論理整合性100%の自動生成エンジン**：アリバイの嘘、改ざん・偽造された提出証拠、共犯者の偽証カバー、無実の隠し事（赤ヘリング）を毎回シード付きで生成。
- **物理感のあるコルクボードUI**：ピンからドラッグ（または2枚クリック）で赤い糸を結び、カード本体のドラッグや付箋メモで自由に盤面を整理可能。
- **デイリー特別事件 & 8種の実績**：毎日共通シードの特別事件に挑戦し、ネタバレなしの戦績テキストをシェア可能。

## ローカル開発・ビルド

```bash
npm install
npm run dev          # 開発サーバー起動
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
4. Steamworks SDK 連携は `steamworks-rs` クレートを Tauri バックエンドに追加し、`src/main.ts` の `unlockAchievement` から IPC 呼び出しするだけで Steam 実績へ 1:1 接続可能。
