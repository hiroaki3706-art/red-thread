import type { z } from 'zod';
import { LlmError, resolveLlmConfig, type LlmConfig } from '@/lib/llm/providers';
import { allowAiCall, allowAll, allowClient } from '@/lib/server/rateLimit';
import { SessionError } from '@/lib/server/session';

const MAX_BODY_BYTES = 20_000;

const fail = (status: number, message: string) => Response.json({ error: message }, { status });

const STATE_MESSAGE = 'ゲームの状態が正しくありません。「最初から」でやり直してください。';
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
  if (!allowClient(client) || !allowAll('all')) return fail(429, '送信が多すぎます。1分ほど待ってから、もう一度送ってください。');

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
    return fail(400, STATE_MESSAGE);
  }

  try {
    const config = resolveLlmConfig(process.env);
    // お試しモードは料金がかからないので数えない
    if (config && !allowAiCall('all')) return fail(429, '本日のAI判定の上限に達しました。時間をおいて、また遊びに来てください。');
    return Response.json(await run(config, parsed.data));
  } catch (error) {
    if (error instanceof SessionError) {
      console.warn('[api] invalid session', error.message);
      return fail(400, STATE_MESSAGE);
    }
    console.error('[api] judge failed', error);
    const status = error instanceof LlmError ? error.status : undefined;
    return fail(502, (status && LLM_STATUS_MESSAGES[status]) || RETRY_MESSAGE);
  }
}
