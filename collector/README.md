# Collector — 匿名イベント集計サーバー

依存パッケージなしの小さな Node.js サーバーです。GitHub Pages 上のブラウザゲームから `navigator.sendBeacon` で届く匿名イベントだけを NDJSON 形式で記録します。

## プライバシーと制限
- **保存する項目**: 時刻 (`t`, UTC秒)・ゲーム名 (`game`)・イベント名 (`event`)・任意の段階 (`stage`) のみ。
- **保存しない項目**: IP アドレス、User-Agent、Referer、Cookie、端末/ユーザー識別子、その他の自由記述。
- **許可オリジン (CORS)**: `https://hiroaki3706-art.github.io` のみ。他のオリジンや `Origin` なしは `403`。
- **イベント許可リスト**: `visit` / `start` / `chapter_clear` / `night_clear` / `demo_clear` / `buy_click`。
- **ゲーム許可リスト**: `night-shift` / `ghost` / `virus` / `fortress`。
- **本文サイズ上限**: 既定 512 バイト超過で `413`。未知のキーは `400`。
- **ログローテーション**: `events.ndjson` が `MAX_LOG_BYTES` (既定 1 MiB) を超えるか UTC 日付が変わると `events.1.ndjson` … `events.<MAX_LOG_FILES>.ndjson` へローテーションし、古い世代を削除します。

## エンドポイント
- `POST /event` (または `POST /`): イベント受信 (`204 No Content`)
- `OPTIONS /event` (または `OPTIONS /`): CORS プリフライト (`204 No Content`)
- `GET /health`: 死活確認 (`200 {"ok":true}`)

## 起動方法

```bash
# Node で直接起動
LOG_DIR=./data PORT=8787 node collector/server.mjs

# Docker で起動
docker build -t redthread-collector ./collector
docker run -d --name redthread-collector -p 8787:8787 -v collector-data:/data redthread-collector
```

## GitHub Pages 側の設定
リポジトリの **Settings → Secrets and variables → Actions → Variables** に `METRICS_URL`（例: `https://metrics.example.com/event`）を設定すると、ビルド時に `VITE_METRICS_URL` として埋め込まれ計測が有効になります。未設定の場合はクライアントは何も送信しません。

反映: `rsync -az collector/ oci-public:/opt/rt-collector/ && ssh oci-public "cd /opt/rt-collector && docker compose up -d --build"`　集計: `ssh oci-public docker exec rt-collector cat /data/events.ndjson`
