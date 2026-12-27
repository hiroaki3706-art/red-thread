import { describe, expect, it } from 'vitest';
import { activeFacts, interrogation } from '@/lib/game/events';
import { enforceRules } from '@/lib/game/rules';
import { findStage, STAGES } from '@/lib/game/stages';
import type { Judgement, TurnRecord } from '@/lib/game/types';
import { judgeTurn } from '@/lib/llm/judge';

const stage = findStage('oversleep')!;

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

const turn = (override: Partial<Judgement> = {}): TurnRecord => ({ text: 'テスト', cardIds: [], judgement: judgement(override), seal: '' });

describe('途中の出来事', () => {
  it('どのステージも、証拠と尋問が最後のターンより前に出る', () => {
    for (const each of STAGES) expect(each.twist.afterTurn).toBeLessThan(each.maxTurns);
  });

  it('新証拠は指定のターンの後に有効になり、否定すると矛盾になる', async () => {
    expect(activeFacts(stage, 1)).toHaveLength(1);
    expect(activeFacts(stage, 2)).toHaveLength(2);
    const request = { stageId: stage.id, anger: 60, credibility: 90, text: '昨日はゲームなんてしてないです', cardIds: [] };
    expect((await judgeTurn(null, { ...request, history: [] })).hasContradiction).toBe(false);
    expect((await judgeTurn(null, { ...request, history: [turn(), turn()] })).hasContradiction).toBe(true);
  });

  it('最後の尋問は、信用を一番削った嘘2つを並べる', () => {
    expect(interrogation(stage, [turn()])).toBeNull();
    const history = [turn({ newLieTag: '熱があった', credibilityDelta: -3 }), turn({ newLieTag: '電車が止まった', credibilityDelta: -20 }), turn({ newLieTag: '別人だった', credibilityDelta: -12 })];
    expect(interrogation(stage, history)).toContain('「電車が止まった」と「別人だった」');
  });

  it('弱点は1回だけ効き、矛盾しているときは効かない', () => {
    const hit = judgement({ hitWeakness: true });
    expect(enforceRules(hit, []).angerDelta).toBe(-22);
    expect(enforceRules(hit, [], true)).toMatchObject({ angerDelta: -10, hitWeakness: false });
    expect(enforceRules({ ...hit, hasContradiction: true }, []).hitWeakness).toBe(false);
  });
});
