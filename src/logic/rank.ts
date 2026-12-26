import type { CaseData, Rank } from '../types';

/** 決め手を暴いたか、全部解いたか、ミスの数で評価する */
export function caseRank(c: CaseData): Rank {
  if (c.contradictions.some((p) => p.isFatal && !p.solved)) return 'C';
  if (c.wrongLinksThisCase === 0 && c.contradictions.every((p) => p.solved)) return 'S';
  return c.wrongLinksThisCase <= 1 ? 'A' : 'B';
}

export function demote(rank: Rank): Rank {
  return rank === 'S' ? 'A' : rank === 'A' ? 'B' : 'C';
}
