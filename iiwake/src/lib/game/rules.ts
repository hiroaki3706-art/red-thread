import { cardsByIds } from './cards';
import {
  BOLD_CARD_COST,
  GAUGE_MAX,
  INITIAL_CREDIBILITY,
  MAX_ANGER_DROP,
  MAX_ANGER_RISE,
  MAX_CREDIBILITY_GAIN,
  MAX_CREDIBILITY_LOSS,
  MIN_CONTRADICTION_LOSS,
  RANK_A_CREDIBILITY,
  RANK_S,
  WEAKNESS_BONUS,
} from './constants';
import type { GameState, Judgement, Outcome, Rank, Stage, TurnRecord } from './types';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

export function createGame(stage: Stage, hand: string[]): GameState {
  return {
    stageId: stage.id,
    hand,
    history: [],
    anger: stage.initialAnger,
    credibility: INITIAL_CREDIBILITY,
    outcome: null,
  };
}

/** AIの数値がどれだけ暴れても、カードごとの強さとゲームのルールの範囲に収める */
export function enforceRules(judgement: Judgement, cardIds: readonly string[], alreadyFound = false): Judgement {
  const cards = cardsByIds(cardIds);
  const boldCount = cards.filter((card) => card.kind === 'bold').length;
  const strength = boldCount > 0 ? 'bold' : cards.length > 0 ? 'normal' : 'none';

  let credibilityDelta = clamp(judgement.credibilityDelta, -MAX_CREDIBILITY_LOSS, MAX_CREDIBILITY_GAIN);
  credibilityDelta = Math.min(credibilityDelta, -BOLD_CARD_COST * boldCount);
  if (judgement.hasContradiction) credibilityDelta = Math.min(credibilityDelta, -MIN_CONTRADICTION_LOSS);

  const hitWeakness = judgement.hitWeakness && !alreadyFound && !judgement.hasContradiction;
  const angerDelta = clamp(judgement.angerDelta, -MAX_ANGER_DROP[strength], MAX_ANGER_RISE);

  return {
    ...judgement,
    hitWeakness,
    // 弱点はカードの上限を超えて効く
    angerDelta: hitWeakness ? Math.min(angerDelta, 0) - WEAKNESS_BONUS : angerDelta,
    credibilityDelta,
    contradictionReason: judgement.hasContradiction ? judgement.contradictionReason : '',
  };
}

function judgeOutcome(stage: Stage, anger: number, credibility: number, turns: number): Outcome | null {
  if (credibility <= 0) return 'exposed';
  if (anger >= GAUGE_MAX) return 'enraged';
  if (turns < stage.maxTurns) return null;
  return anger <= stage.clearAnger ? 'cleared' : 'timeout';
}

export function applyTurn(stage: Stage, state: GameState, record: TurnRecord): GameState {
  if (state.outcome) return state;
  const anger = clamp(state.anger + record.judgement.angerDelta, 0, GAUGE_MAX);
  const credibility = clamp(state.credibility + record.judgement.credibilityDelta, 0, GAUGE_MAX);
  const history = [...state.history, record];
  return {
    ...state,
    anger,
    credibility,
    history,
    hand: state.hand.filter((id) => !record.cardIds.includes(id)),
    outcome: judgeOutcome(stage, anger, credibility, history.length),
  };
}

export function rankOf(outcome: Outcome, anger: number, credibility: number): Rank {
  if (outcome === 'enraged' || outcome === 'exposed') return 'D';
  if (outcome === 'timeout') return 'C';
  if (credibility >= RANK_S.credibility && anger <= RANK_S.anger) return 'S';
  return credibility >= RANK_A_CREDIBILITY ? 'A' : 'B';
}
