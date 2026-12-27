import { afterEach, describe, expect, it, vi } from 'vitest';
import { judgeTurn } from '@/lib/llm/judge';
import type { LlmConfig } from '@/lib/llm/providers';

const answer = {
  angerDelta: -90,
  credibilityDelta: 0,
  hasContradiction: false,
  contradictionReason: '',
  newLieTag: 'とても長い嘘の要約'.repeat(10),
  judgeComment: '寸評',
  reply: 'ほう。',
  emotion: 'neutral',
  hitWeakness: false,
};

const request = { stageId: 'misfire', history: [], anger: 70, credibility: 100, text: 'すみません', cardIds: ['doppel'] };

const reply = (body: unknown, status = 200) => {
  const fetchMock = vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

const cases: [LlmConfig['provider'], (text: string) => unknown, string][] = [
  ['gemini', (text) => ({ candidates: [{ content: { parts: [{ text }] } }] }), 'generativelanguage.googleapis.com'],
  ['openai', (text) => ({ choices: [{ message: { content: text } }] }), 'api.openai.com'],
  ['anthropic', (text) => ({ content: [{ type: 'text', text }], stop_reason: 'end_turn' }), 'api.anthropic.com'],
];

describe.each(cases)('%s', (provider, wrap, host) => {
  const config: LlmConfig = { provider, apiKey: 'test-key', model: 'test-model' };

  it('応答を読み取り、数値と文字数をルールの範囲に収める', async () => {
    const fetchMock = reply(wrap(JSON.stringify(answer)));
    const result = await judgeTurn(config, request);
    expect(result.angerDelta).toBe(-35);
    expect(result.credibilityDelta).toBe(-8);
    expect(result.newLieTag).toHaveLength(40);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(host);
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('test-key');
  });

  it('APIエラーと形の崩れた応答は失敗にする', async () => {
    reply({ error: 'bad key' }, 401);
    await expect(judgeTurn(config, request)).rejects.toThrow('401');
    reply(wrap('{"reply":"x"}'));
    await expect(judgeTurn(config, request)).rejects.toThrow();
  });
});
