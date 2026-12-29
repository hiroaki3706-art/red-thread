// 依存なしの匿名イベント集計サーバー。
// 個人情報・IP・User-Agent・Cookie・識別子は一切保存しない。
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { appendFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

export const ALLOWED_ORIGIN = 'https://hiroaki3706-art.github.io';
export const ALLOWED_GAMES = new Set(['night-shift', 'ghost', 'virus', 'fortress']);
export const ALLOWED_EVENTS = new Set([
  'visit',
  'start',
  'chapter_clear',
  'night_clear',
  'demo_clear',
  'buy_click',
]);
export const STAGE_RE = /^[a-z0-9_-]{1,24}$/;
export const MAX_BODY_BYTES = 512;
export const DEFAULT_MAX_LOG_BYTES = 1024 * 1024;
export const DEFAULT_MAX_LOG_FILES = 7;

const ALLOWED_KEYS = new Set(['game', 'event', 'stage']);
const ALLOWED_CONTENT_TYPES = new Set(['', 'text/plain', 'application/json']);

/** 許可リスト外のイベント・ゲーム名・未知キーを弾き、匿名フィールドだけ返す */
export function validateEvent(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_KEYS.has(key)) return null;
  }
  const { game, event, stage } = raw;
  if (typeof game !== 'string' || !ALLOWED_GAMES.has(game)) return null;
  if (typeof event !== 'string' || !ALLOWED_EVENTS.has(event)) return null;
  if (stage !== undefined) {
    if (typeof stage !== 'string' || !STAGE_RE.test(stage)) return null;
    return { game, event, stage };
  }
  return { game, event };
}

const utcDate = (d) => d.toISOString().slice(0, 10);

/** サイズ上限＋日付切り替えでローテーションする NDJSON ライター */
export function createLogWriter({
  logDir,
  maxBytes = DEFAULT_MAX_LOG_BYTES,
  maxFiles = DEFAULT_MAX_LOG_FILES,
  now = () => new Date(),
}) {
  const activePath = path.join(logDir, 'events.ndjson');
  const rotatedPath = (n) => path.join(logDir, `events.${n}.ndjson`);
  let ready = false;
  let activeDay = null;
  let chain = Promise.resolve();

  async function rotate() {
    if (maxFiles < 1) {
      await rm(activePath, { force: true });
      return;
    }
    await rm(rotatedPath(maxFiles), { force: true });
    for (let i = maxFiles - 1; i >= 1; i -= 1) {
      await rename(rotatedPath(i), rotatedPath(i + 1)).catch((err) => {
        if (err?.code !== 'ENOENT') throw err;
      });
    }
    await rename(activePath, rotatedPath(1)).catch((err) => {
      if (err?.code !== 'ENOENT') throw err;
    });
  }

  async function writeLine(record) {
    if (!ready) {
      await mkdir(logDir, { recursive: true });
      ready = true;
    }
    const line = `${JSON.stringify(record)}\n`;
    const lineBytes = Buffer.byteLength(line, 'utf8');
    const today = utcDate(now());
    const st = await stat(activePath).catch((err) => {
      if (err?.code === 'ENOENT') return null;
      throw err;
    });
    if (st && st.size > 0) {
      const fileDay = activeDay ?? utcDate(st.mtime);
      const overSize = st.size + lineBytes > maxBytes;
      const dayChanged = fileDay !== today;
      if (overSize || dayChanged) await rotate();
    }
    await appendFile(activePath, line, 'utf8');
    activeDay = today;
  }

  return {
    append(record) {
      const task = chain.then(() => writeLine(record));
      // 1件の書込エラーでキュー全体が止まらないようにする
      chain = task.catch(() => {});
      return task;
    },
    flush() {
      return chain;
    },
  };
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('payload too large');
  }
}

/** 本文サイズ上限を守りながらリクエスト本文を読む */
function readBody(req, maxBytes) {
  const declared = req.headers['content-length'];
  if (declared !== undefined) {
    const len = Number(declared);
    if (!Number.isFinite(len) || len < 0 || len > maxBytes) {
      req.resume();
      return Promise.reject(new PayloadTooLargeError());
    }
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        req.pause();
        fail(new PayloadTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks, total).toString('utf8'));
    });
    req.on('error', fail);
  });
}

function sendEmpty(res, status, headers = {}) {
  res.writeHead(status, {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end();
}

export function createCollectorServer(options = {}) {
  const {
    logDir = path.resolve('data'),
    maxBodyBytes = MAX_BODY_BYTES,
    maxLogBytes = DEFAULT_MAX_LOG_BYTES,
    maxLogFiles = DEFAULT_MAX_LOG_FILES,
    allowedOrigin = ALLOWED_ORIGIN,
    now = () => new Date(),
  } = options;

  const writer = createLogWriter({
    logDir,
    maxBytes: maxLogBytes,
    maxFiles: maxLogFiles,
    now,
  });

  const server = http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      const method = req.method ?? 'GET';

      if (pathname === '/health') {
        if (method !== 'GET') return sendEmpty(res, 405, { Allow: 'GET' });
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        });
        res.end('{"ok":true}');
        return;
      }

      if (pathname !== '/event' && pathname !== '/') {
        return sendEmpty(res, 404);
      }

      const origin = req.headers.origin;
      const originOk = origin === allowedOrigin;

      if (method === 'OPTIONS') {
        if (!originOk) return sendEmpty(res, 403, { Vary: 'Origin' });
        return sendEmpty(res, 204, {
          'Access-Control-Allow-Origin': allowedOrigin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        });
      }

      if (method !== 'POST') {
        return sendEmpty(res, 405, { Allow: 'POST, OPTIONS' });
      }

      if (!originOk) {
        req.resume();
        return sendEmpty(res, 403, { Vary: 'Origin' });
      }

      const corsHeaders = {
        'Access-Control-Allow-Origin': allowedOrigin,
        Vary: 'Origin',
      };

      const rawCt = req.headers['content-type'] ?? '';
      const mediaType = rawCt.split(';')[0].trim().toLowerCase();
      if (!ALLOWED_CONTENT_TYPES.has(mediaType)) {
        req.resume();
        return sendEmpty(res, 415, corsHeaders);
      }

      let body;
      try {
        body = await readBody(req, maxBodyBytes);
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          return sendEmpty(res, 413, corsHeaders);
        }
        return sendEmpty(res, 400, corsHeaders);
      }

      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        return sendEmpty(res, 400, corsHeaders);
      }

      const valid = validateEvent(parsed);
      if (!valid) return sendEmpty(res, 400, corsHeaders);

      const record = {
        t: `${now().toISOString().slice(0, 19)}Z`,
        ...valid,
      };
      await writer.append(record);
      return sendEmpty(res, 204, corsHeaders);
    } catch {
      if (!res.headersSent) sendEmpty(res, 500);
    }
  });

  server.headersTimeout = 5000;
  server.requestTimeout = 5000;
  server.keepAliveTimeout = 5000;

  return { server, writer };
}

function intEnv(name, fallback, min = 1) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const host = process.env.HOST || '0.0.0.0';
  const port = intEnv('PORT', 8787, 1);
  const logDir = process.env.LOG_DIR || path.resolve('data');
  const maxBodyBytes = intEnv('MAX_BODY_BYTES', MAX_BODY_BYTES, 64);
  const maxLogBytes = intEnv('MAX_LOG_BYTES', DEFAULT_MAX_LOG_BYTES, 1024);
  const maxLogFiles = intEnv('MAX_LOG_FILES', DEFAULT_MAX_LOG_FILES, 0);

  const { server, writer } = createCollectorServer({
    logDir,
    maxBodyBytes,
    maxLogBytes,
    maxLogFiles,
    allowedOrigin: ALLOWED_ORIGIN,
  });

  server.listen(port, host, () => {
    console.log(`collector listening on http://${host}:${port} (origin: ${ALLOWED_ORIGIN})`);
  });

  const shutdown = () => {
    server.close(() => {
      void writer.flush().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
