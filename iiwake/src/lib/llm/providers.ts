import Anthropic from '@anthropic-ai/sdk';
import type { LlmPrompt } from './prompt';

const TIMEOUT_MS = 30_000;

const PROVIDERS = ['gemini', 'openai', 'anthropic'] as const;
type Provider = (typeof PROVIDERS)[number];

export interface LlmConfig {
  provider: Provider;
  apiKey: string;
  model: string;
}

const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-6-luna',
  anthropic: 'claude-opus-5-6',
};

type Env = Readonly<Record<string, string | undefined>>;

/** null ならモックで動かす */
export function resolveLlmConfig(env: Env): LlmConfig | null {
  if (env.MOCK_MODE === '1' || env.MOCK_MODE === 'true') return null;
  const keys: Record<Provider, string | undefined> = {
    gemini: env.GEMINI_API_KEY,
    openai: env.OPENAI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
  };
  const provider = PROVIDERS.find((name) => name === env.LLM_PROVIDER) ?? PROVIDERS.find((name) => keys[name]);
  const apiKey = provider && keys[provider];
  if (!provider || !apiKey) return null;
  return { provider, apiKey, model: env.LLM_MODEL || DEFAULT_MODEL[provider] };
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new LlmError(`LLM API ${response.status}: ${(await response.text()).slice(0, 500)}`, response.status);
  }
  return response.json();
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

interface OpenAiResponse {
  choices?: { message?: { content?: string | null } }[];
}

async function requestClaude(config: LlmConfig, prompt: LlmPrompt): Promise<string> {
  const client = new Anthropic({ apiKey: config.apiKey, timeout: TIMEOUT_MS, maxRetries: 1 });
  try {
    const response = await client.beta.messages.create({
      model: config.model,
      max_tokens: 16000,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      // 会話ゲームなので、待ち時間を短くする
      output_config: { effort: 'low', format: { type: 'json_schema', schema: prompt.schema } },
      // 安全判定で断られた場合は、APIの側で別のモデルに引き継ぐ
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    if (response.stop_reason !== 'end_turn') throw new LlmError(`LLMの応答が完了しませんでした: ${response.stop_reason}`);
    return response.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  } catch (error) {
    if (error instanceof Anthropic.APIError) throw new LlmError(`LLM API ${error.status}: ${error.message}`, error.status);
    throw error;
  }
}

async function requestText(config: LlmConfig, prompt: LlmPrompt): Promise<string | undefined | null> {
  if (config.provider === 'anthropic') return requestClaude(config, prompt);
  if (config.provider === 'gemini') {
    const data = (await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
      { 'x-goog-api-key': config.apiKey },
      {
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: prompt.schema },
      },
    )) as GeminiResponse;
    return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('');
  }
  const data = (await postJson(
    'https://api.openai.com/v1/chat/completions',
    { Authorization: `Bearer ${config.apiKey}` },
    {
      model: config.model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'output', strict: true, schema: prompt.schema } },
    },
  )) as OpenAiResponse;
  return data.choices?.[0]?.message?.content;
}

export async function generateJson(config: LlmConfig, prompt: LlmPrompt): Promise<unknown> {
  const text = await requestText(config, prompt);
  if (!text) throw new LlmError('LLMの応答が空でした');
  return JSON.parse(text);
}
