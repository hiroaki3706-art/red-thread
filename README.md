# NIGHT SHIFT OS — 深夜の怪異駆除デスクトップ

レトロOSの画面そのものを戦場にした、**仕事シム × 心理ホラー × リアルタイム怪異駆除ローグライト**。
午前0時〜午前5時まで、次々と湧き出る怪異ウィンドウを物理ドラッグ（ゴミ箱シュレッダー）とホットバーツールで撃退し、前任者が遺した機密ログを復号せよ。

遊ぶ: https://hiroaki3706-art.github.io/red-thread/

## 遊び方
- **掴んで投げる**：勢いよく離すと窓が飛び、ぶつけた窓も壊れる。ゴミ箱に直接叩き込むと高得点。
- **怪異ごとに倒し方が違う**：逃げるエラーは掴めないので窓をぶつける。爆弾は群れに投げ込む。強制アップデートは×を連打。
- **事件**：勤務中にポップアップの嵐、爆弾、停電が起きる。
- **コンボ**：投げる・捨てる・ツールで続けて倒すと伸びる（×ボタンでは伸びない）。8ごとに OVERDRIVE。
- **クリックの罠**：`POPUP` の「OK」は増殖、`MIMIC`（偽警告）の「×」は大ダメージ。
- **ツール（`1`〜`5`）**：`TASK KILL` / `FREEZE.EXE` / `FIREWALL` / `PURGE_ALL` / `SCANNER`。
- **結末は2つ**：「視線」を一度も消さずに5夜を越えると、もう一つの結末を選べる。
- **第6夜「OSの反乱」**：結末を一度見ると解放。ゴミ箱が壊れ、マウスが反転する。
- **モード**：キャンペーン（夜ごとに続きから再開可）、本日のシフト、エンドレス。日本語／英語。

## ローカル開発・ビルド

```bash
npm install
npm run dev          # 開発サーバー起動
npm test             # ルールの単体テスト
npm run lint
npm run build        # 型チェック + 本番ビルド (dist/)
npm run build:itch   # itch.io 配布用 ZIP 生成 (release/night-shift-os-itch.zip)
```

## Steam / デスクトップ版 (Tauri) ビルド手順

1. Rust (`rustup`) をインストール: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
2. Tauri CLI を追加して初期化:
   ```bash
   npm install -D @tauri-apps/cli
   npx tauri init --app-name "NIGHT SHIFT OS" --window-title "NIGHT SHIFT OS" --frontend-dist "../dist" --dev-url "http://localhost:5173"
   ```
3. ビルド: `npx tauri build`（macOS `.app`/`.dmg`・Windows `.exe`/`.msi` を生成）

## 公開
`main` へ push すると GitHub Pages に自動デプロイされます。
支援ボタンは、GitHub の Actions 変数 `SUPPORT_URL` を設定すると表示されます。

## 試作：ウイルス追放（謎解き）
`/virus/` に試作があります（やさしい8章・むずかしい6章）。`/virus/#daily` は日付ごとに自動生成する毎日版（試し運用）です。ホーム画面から2人協力とオンライン対戦も遊べます。通信は WebRTC（PeerJS の無料公開サーバーで仲介）で、自前のサーバーはありません。

- 情報の攻防戦：攻撃側は3分でどれだけ情報を盗めるか、防御側はどれだけ守れるかを同時に競う（CPU戦・オンライン）。被害が50以上なら攻撃側の勝ち。守る側は被害が終了まで分からず、メール・プロセス・通信を調べて見分ける。練習（チュートリアル）と6段階のランクつき（記録はブラウザ内で、全国順位はありません）
- コマンドプロンプト：tasklist / netstat / taskkill などで操作できる
- ウイルス工房：ファイル名・置き場所・連携・メモ・ヒントを自分で書いて問題を作り、自分でクリアしたらURLで配れる
- 幅900px以上ではデスクトップ表示（アイコンとドラッグできるウィンドウ）
- マイPC：自分のPCのセキュリティ対策（メールフィルター・多要素認証・対策ソフト・ファイアウォール・暗号化）を強化する。守る側のときに効く（記録はブラウザ内）
- パソコン向け（スマホでも遊べるが操作しづらい）。コードは `src/virus/`。itch.io 用 ZIP には含めません。

## 試作：ZERO DAY OPS（ハッキング×セキュリティ対戦）
`/fortress/` にあります(名前は仮で、商標は未調査)。自社のネットワークにセキュリティ対策を入れ、他の会社を端末のコマンドやボタンでハッキングします。パソコン推奨、スマホは横向き。

- サーバー未設定なら CPU 戦（記録はブラウザ内）。全国ランキングと自動マッチングは `server/`（Cloudflare Workers + D1）を公開し、`VITE_FORTRESS_API` を設定すると有効になります。手順は [server/README.md](server/README.md)。
- 戦闘は乱数なしで、サーバーが操作列から結果を計算し直します。共通の決まりは `src/fortress/game/`。絵は `src/fortress/ui/art.ts` の自作SVGです。
