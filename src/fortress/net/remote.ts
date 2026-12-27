// サーバーを保存先にする。結果はサーバーが計算し直すので、端末側の書き換えは効かない。
import type { Backend } from './backend';

export const ACCOUNT_KEY = 'fortress-account';
const KEY = ACCOUNT_KEY;

interface Account { id: string; secret: string }

const randomHex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

/** 名前もメールも聞かない。ブラウザごとのランダムな鍵が、そのまま本人確認になる */
function account(storage: Storage): Account {
  try {
    const value = JSON.parse(storage.getItem(KEY) ?? 'null') as Account | null;
    if (value?.id && value.secret) return value;
  } catch {
    // 壊れていれば作り直す
  }
  const fresh = { id: randomHex(12), secret: randomHex(24) };
  storage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}

export function remoteBackend(url: string, storage: Storage): Backend {
  const who = account(storage);
  async function call<T>(path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${url.replace(/\/$/, '')}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${who.id}.${who.secret}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new Error('サーバーに接続できません。通信状態を確かめて、もう一度お試しください。');
    }
    const data = (await response.json().catch(() => null)) as (T & { message?: string }) | null;
    if (!response.ok || !data) throw new Error(data?.message ?? `サーバーでエラーが起きました（${response.status}）。少し待ってからお試しください。`);
    return data;
  }
  return {
    online: true,
    me: () => call('/me'),
    command: (command) => call('/command', command),
    targets: (mode) => call(`/targets?mode=${mode}`),
    startRaid: (targetId) => call('/raid/start', { targetId }),
    finishRaid: (raidId, actions) => call('/raid/finish', { raidId, actions }),
    defenses: () => call('/defenses'),
    ranking: () => call('/ranking'),
    challengeRanking: () => call('/challenge'),
  };
}
