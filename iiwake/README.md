# 言い訳ビルド（仮題・商標未調査）

やらかした直後から始まる、3〜5ターンの言い訳シミュレーションゲーム。親フォルダのゲームとは独立した Next.js アプリです。

## 起動

```bash
npm install
npm run dev      # http://localhost:3000
```

APIキーがなければ「お試しモード」（キーワードによる簡易判定）で最後まで遊べます。

## AI判定にする

```bash
cp .env.example .env.local   # GEMINI_API_KEY・OPENAI_API_KEY・ANTHROPIC_API_KEY のどれかを書いて、再起動
```

キーはサーバー側（`/api/turn`・`/api/result`）でだけ使います。AIの呼び出しに失敗した場合は、モックに切り替えず画面にエラーを出します。

## 確認

```bash
npm test && npm run typecheck && npm run lint && npm run build
```

## 構成

| 場所 | 内容 |
| --- | --- |
| `src/lib/game/` | ステージ・カード・勝敗とランクの判定（AIの数値はここで上下限に丸める） |
| `src/lib/llm/` | プロンプト、Gemini / OpenAI の切り替え、モック判定 |
| `src/components/`・`src/hooks/` | 画面と進行 |

ステージの追加は `stages.ts` と `mockLines.ts`（モックのセリフ）に書き足します。

## 公開する前に

- 対戦の状態はブラウザが持ち、サーバーは判定ごとの署名を確かめて怒り・信用・結末を計算し直します。AIキーを変えると、遊びかけの対戦は最初からになります
- シェア文のURLは、開いているサイトのアドレスが自動で入ります（localhost では入りません）

- サーバーが必要なので、GitHub Pages には置けません（Vercel などの Node 環境が必要）
- 回数制限（1人1分30回・全体1分120回・AI判定は1日 `LLM_DAILY_LIMIT` 回）はサーバー1台のメモリ内だけで、複数台や再起動をまたぎません。AIキーを入れて公開するなら、提供元の側で利用額の上限を設定してください
- PWA はホーム画面に追加するための manifest のみです（オフラインでは動きません）
