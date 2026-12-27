import { describe, expect, it } from 'vitest';
import { withPlayUrl } from '@/lib/game/share';
import { saveSchema } from '@/lib/game/schema';
import type { TurnRecord } from '@/lib/game/types';
import { judgeTurn } from '@/lib/llm/judge';
import { closeTurn, openResult, openTurn, sealKey, SessionError } from '@/lib/server/session';

const key = sealKey(null);

async function play(history: TurnRecord[], text: string): Promise<TurnRecord> {
  const request = { stageId: 'misfire', history, text, cardIds: [] };
  const judgement = await judgeTurn(null, openTurn(key, request));
  return { text, cardIds: [], ...closeTurn(key, request, judgement) };
}

async function fullGame() {
  const history: TurnRecord[] = [];
  for (const text of ['本当に申し訳ありません。', '深く反省しています。', 'お詫びします。二度としません。']) {
    history.push(await play(history, text));
  }
  return history;
}

const result = (history: TurnRecord[]) => openResult(key, { stageId: 'misfire', history });

describe('対戦データの署名', () => {
  it('署名どおりの履歴は、怒りと結末を計算し直せる', async () => {
    const opened = result(await fullGame());
    expect(opened.outcome).toBeTruthy();
    expect(opened.anger).toBeLessThan(70);
  });

  it('判定を書き換えた履歴は受け付けない', async () => {
    const history = await fullGame();
    history[0] = { ...history[0], judgement: { ...history[0].judgement, angerDelta: -100 } };
    expect(() => result(history)).toThrow(SessionError);
  });

  it('順番の入れ替えと、別の鍵の署名は受け付けない', async () => {
    const history = await fullGame();
    expect(() => result([history[1], history[0], history[2]])).toThrow(SessionError);
    expect(() => openResult(sealKey({ provider: 'gemini', apiKey: 'x', model: 'm' }), { stageId: 'misfire', history })).toThrow(SessionError);
  });

  it('途中では結果を出せない', async () => {
    const history = await fullGame();
    expect(() => result(history.slice(0, 2))).toThrow(SessionError);
  });
});

describe('保存データ', () => {
  it('古い形式や壊れた内容は読み込まない', () => {
    expect(saveSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(saveSchema.safeParse({ version: 2, game: { stageId: 'misfire' } }).success).toBe(false);
    expect(saveSchema.safeParse(null).success).toBe(false);
  });
});

describe('シェア文のURL', () => {
  it('公開先ではURLを足し、手元では足さない', () => {
    expect(withPlayUrl('a', 'https://example.com/play/misfire')).toBe('a\nhttps://example.com');
    expect(withPlayUrl('a', 'http://localhost:3000/play/misfire')).toBe('a');
  });
});
