import { createRng } from '../rng';
import type { CaseData, ContradictionPair, EvidenceCard } from '../types';
import { cardsConflict } from './claims';

/** 突きつけに失敗できる回数（この回数に達すると犯人は口を閉ざす） */
export const SHOWDOWN_MAX_MISSES = 2;

/** 犯人の反論として蒸し返される嘘。古い保存データには無いので空になる */
export function showdownRounds(c: CaseData): ContradictionPair[] {
  return c.contradictions.filter((p) => p.retort && (p.id === 'ct_l1' || p.id === 'ct_l2'));
}

/** 突きつけられる候補。嘘だと分かっているカードは出さない。生成順だと正解が先頭に並ぶので混ぜる */
export function showdownChoices(c: CaseData): EvidenceCard[] {
  return createRng(c.seed).shuffle(c.cards.filter((x) => x.unlocked && !x.isLie));
}

export function breaksRetort(c: CaseData, pair: ContradictionPair, card: EvidenceCard): boolean {
  const lie = c.cards.find((x) => x.id === pair.cardA);
  return Boolean(lie && cardsConflict(lie, card));
}
