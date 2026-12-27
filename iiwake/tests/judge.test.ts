import { describe, expect, it } from 'vitest';
import { applyTurn, createGame } from '@/lib/game/rules';
import type { TurnInput } from '@/lib/game/schema';
import { findStage, STAGES } from '@/lib/game/stages';
import { judgeTurn, summarize } from '@/lib/llm/judge';
import { MOCK_QUESTIONS } from '@/lib/llm/mockLines';
import { resolveLlmConfig } from '@/lib/llm/providers';
import { CARDS } from '@/lib/game/cards';

const request = (override: Partial<TurnInput>): TurnInput => ({
  stageId: 'misfire',
  history: [],
  anger: 70,
  credibility: 100,
  text: '本当に申し訳ありません。昨日の18時の会議の件で動揺していました。',
  cardIds: [],
  ...override,
});

/** 同じ打ち方を最後まで続けて、結末を返す */
async function playThrough(stageId: string, plays: { text: string; cardIds: string[] }[]) {
  const stage = findStage(stageId)!;
  let state = createGame(stage, plays.flatMap((play) => play.cardIds));
  for (const play of plays) {
    if (state.outcome) break;
    const judgement = await judgeTurn(null, { stageId, history: state.history, anger: state.anger, credibility: state.credibility, ...play });
    state = applyTurn(stage, state, { ...play, judgement, seal: '' });
  }
  return state;
}

describe('モック判定', () => {
  it('確定ファクトの否定は矛盾になる', async () => {
    const result = await judgeTurn(null, request({ text: 'まだ読んでないですよね？' }));
    expect(result.hasContradiction).toBe(true);
    expect(result.credibilityDelta).toBeLessThanOrEqual(-35);
    expect(result.angerDelta).toBeGreaterThan(0);
  });

  it('全ステージの全カードに返事がある', () => {
    for (const stage of STAGES) {
      for (const id of ['none', ...CARDS.map((card) => card.id)]) {
        expect(MOCK_QUESTIONS[stage.id][id], `${stage.id}/${id}`).toBeTruthy();
      }
    }
  });

  it('全ステージが、誠実で具体的な言い訳ならクリアできる', async () => {
    const cards = [['doppel'], ['yours'], ['train'], ['sick'], ['family']];
    for (const stage of STAGES) {
      const plays = Array.from({ length: stage.maxTurns }, (_, i) => ({
        text: `本当に申し訳ありません。${i + 9}時に駅の病院で起きたことを正直にお話しします。`,
        cardIds: cards[i],
      }));
      const state = await playThrough(stage.id, plays);
      expect(state.outcome, stage.id).toBe('cleared');
    }
  });

  it('逆ギレを続けると失敗し、総評も作れる', async () => {
    const state = await playThrough('oversleep', [
      { text: 'うるさいな', cardIds: [] },
      { text: '別にいいでしょ', cardIds: [] },
    ]);
    expect(state.outcome).toBe('enraged');
    const summary = await summarize(null, { stageId: 'oversleep', history: state.history, anger: state.anger, credibility: state.credibility, outcome: 'enraged' });
    expect(summary.rank).toBe('D');
    expect(summary.shareText).toContain('激怒で即終了');
  });
});

describe('LLMの切り替え', () => {
  it('キーがなければモック、あれば設定に従う', () => {
    expect(resolveLlmConfig({})).toBeNull();
    expect(resolveLlmConfig({ GEMINI_API_KEY: 'x', MOCK_MODE: '1' })).toBeNull();
    expect(resolveLlmConfig({ OPENAI_API_KEY: 'x' })?.provider).toBe('openai');
    expect(resolveLlmConfig({ GEMINI_API_KEY: 'a', OPENAI_API_KEY: 'b', LLM_PROVIDER: 'openai' })?.apiKey).toBe('b');
  });
});
