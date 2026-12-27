# 対人戦サーバーの公開手順

公開中: https://zeroday-fortress.hiroaki3706.workers.dev (GitHub の Actions 変数 `FORTRESS_API` で接続)。コードを直した時は `npx wrangler@4 deploy`。CPU戦に戻す時は変数を消して再デプロイします。

全国ランキングと自動マッチングは、このサーバーを公開すると使えるようになります(Cloudflare の無料枠で動きます。無料枠を超える設定はしていません)。

1. https://dash.cloudflare.com でアカウントを作る
2. このフォルダで次を順に実行する

```sh
npx wrangler@4 login
npx wrangler@4 d1 create zeroday-fortress      # 表示された database_id を wrangler.toml に貼る
npx wrangler@4 d1 execute zeroday-fortress --remote --file schema.sql
npx wrangler@4 deploy                          # 表示された https://...workers.dev を控える
```

3. GitHub の Settings → Secrets and variables → Actions → Variables に `FORTRESS_API` = 控えたURL を追加し、Actions の「Deploy to GitHub Pages」を再実行する

## 手元で試す

```sh
npx wrangler@4 d1 execute zeroday-fortress --local --file schema.sql
npx wrangler@4 dev --port 8798 --var ALLOWED_ORIGIN:'*'
# 別のターミナルで(プロジェクトの直下)
VITE_FORTRESS_API=http://localhost:8798 npm run dev
```
