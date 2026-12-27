import type { z } from 'zod';
import { LlmError, resolveLlmConfig, type LlmConfig } from '@/lib/llm/providers';

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;
const MAX_BODY_BYTES = 20_000;

const hits = new Map<string, number[]>();

/** 1台のサーバー内だけの簡易制限。APIキーの使い過ぎを防ぐ */
function isRateLimited(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > MAX_REQUESTS_PER_WINDOW;
}

const fail = (status: number, message: string) => Response.json({ error: message }, { status });

const RETRY_MESSAGE = 'AIの判定に失敗しました。文章はそのまま残っているので、少し待ってもう一度送ってください。';
const KEY_MESSAGE = 'AIのAPIキーが使えません。.env.local のキーを確認して、アプリを起動し直してください。';

/** 待っても直らない失敗は、直し方を伝える */
const LLM_STATUS_MESSAGES: Record<number, string> = {
  401: KEY_MESSAGE,
  402: 'AIの残高がありません。APIの提供元で支払い設定を確認してください。',
  403: KEY_MESSAGE,
  404: 'AIのモデルが見つかりません。.env.local の LLM_MODEL を確認してください。',
  429: 'AIの利用上限に達したか、残高がありません。APIの提供元で残高と上限を確認してください。',
};

export async function handleLlmRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
  run: (config: LlmConfig | null, body: T) => Promise<unknown>,
): Promise<Response> {
  const client = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (isRateLimited(client)) return fail(429, '送信が多すぎます。1分ほど待ってから、もう一度送ってください。');

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return fail(413, '送る内容が大きすぎます。最初からやり直してください。');

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail(400, '通信内容が壊れていました。ページを再読み込みしてください。');
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.warn('[api] invalid request', parsed.error.issues);
    return fail(400, 'ゲームの状態が正しくありません。「最初から」でやり直してください。');
  }

  try {
    return Response.json(await run(resolveLlmConfig(process.env), parsed.data));
  } catch (error) {
    console.error('[api] judge failed', error);
    const status = error instanceof LlmError ? error.status : undefined;
    return fail(502, (status && LLM_STATUS_MESSAGES[status]) || RETRY_MESSAGE);
  }
}
