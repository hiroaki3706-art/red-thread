import type { Claim, EvidenceCard } from '../types';

function clashes(a: Claim, b: Claim): boolean {
  switch (a.type) {
    case 'at':
      return (
        (b.type === 'at' && a.who === b.who && a.room !== b.room) ||
        (b.type === 'notAt' && a.who === b.who && a.room === b.room) ||
        (b.type === 'emptyRoom' && a.room === b.room) ||
        (b.type === 'alone' && a.room === b.room && a.who !== b.who)
      );
    case 'did':
      return b.type === 'didNot' && a.who === b.who && a.deed === b.deed;
    case 'recording':
      return b.type === 'invalidRecording' && a.id === b.id;
    default:
      return false;
  }
}

/** 2枚のカードが同時には成り立たないか */
export function cardsConflict(a: EvidenceCard, b: EvidenceCard): boolean {
  return a.claims.some((x) => b.claims.some((y) => clashes(x, y) || clashes(y, x)));
}
