import { describe, expect, it } from 'vitest';
import { dealHand, findCard } from '@/lib/game/cards';
import { applyTurn, createGame, enforceRules, rankOf } from '@/lib/game/rules';
import { turnRequestSchema } from '@/lib/game/schema';
import { findStage } from '@/lib/game/stages';
import type { Judgement } from '@/lib/game/types';

const stage = findStage('misfire')!;

const judgement = (override: Partial<Judgement> = {}): Judgement => ({
  angerDelta: -10,
  credibilityDelta: -5,
  hasContradiction: false,
  contradictionReason: '',
  newLieTag: '',
  judgeComment: '',
  reply: 'ふむ。',
  emotion: 'neutral',
  hitWeakness: false,
  ...override,
});

const play = (deltas: Partial<Judgement>[]) =>
  deltas.reduce(
    (state, delta) => applyTurn(stage, state, { text: 'テスト', cardIds: [], judgement: judgement(delta), seal: '' }),
    createGame(stage, dealHand()),
  );

describe('勝敗', () => {
  it('最終ターンで怒りが目標以下なら成功', () => {
    expect(play([{ angerDelta: -20 }, { angerDelta: -10 }, { angerDelta: -10 }]).outcome).toBe('cleared');
  });
  it('目標に届かなければ時間切れ', () => {
    expect(play([{ angerDelta: -5 }, { angerDelta: -5 }, { angerDelta: -5 }]).outcome).toBe('timeout');
  });
  it('怒り100と信用0は途中でも終了し、以後は変化しない', () => {
    expect(play([{ angerDelta: 30 }]).outcome).toBe('enraged');
    const exposed = play([{ credibilityDelta: -100 }, { angerDelta: -10 }]);
    expect(exposed.outcome).toBe('exposed');
    expect(exposed.history).toHaveLength(1);
  });
  it('失敗はD、時間切れはC', () => {
    expect(rankOf('exposed', 10, 0)).toBe('D');
    expect(rankOf('timeout', 40, 90)).toBe('C');
    expect(rankOf('cleared', 10, 80)).toBe('S');
  });
});

describe('AIの数値の補正', () => {
  it('カードの強さを超えて怒りは下がらない', () => {
    expect(enforceRules(judgement({ angerDelta: -100 }), []).angerDelta).toBe(-12);
    expect(enforceRules(judgement({ angerDelta: -100 }), ['train']).angerDelta).toBe(-18);
    expect(enforceRules(judgement({ angerDelta: -100 }), ['doppel']).angerDelta).toBe(-35);
  });
  it('強引な嘘と矛盾は必ず信用を削る', () => {
    expect(enforceRules(judgement({ credibilityDelta: 5 }), ['doppel']).credibilityDelta).toBe(-8);
    expect(enforceRules(judgement({ credibilityDelta: 0, hasContradiction: true }), []).credibilityDelta).toBe(-15);
  });
});

describe('手札と入力チェック', () => {
  it('手札は重複なしで通常4枚・強引2枚', () => {
    const hand = dealHand();
    expect(new Set(hand).size).toBe(6);
    expect(hand.filter((id) => findCard(id)?.kind === 'bold')).toHaveLength(2);
  });
  it('使ったカードの再利用と知らないステージは弾く', () => {
    const base = { stageId: 'misfire', history: [], anger: 70, credibility: 100, text: 'すみません', cardIds: ['train'] };
    expect(turnRequestSchema.safeParse(base).success).toBe(true);
    const reused = { ...base, history: [{ text: '電車です', cardIds: ['train'], judgement: judgement() }] };
    expect(turnRequestSchema.safeParse(reused).success).toBe(false);
    expect(turnRequestSchema.safeParse({ ...base, stageId: 'none' }).success).toBe(false);
  });
});
