import { describe, expect, it } from 'vitest';
import { generateCase } from '../src/caseGen';
import { cardsConflict } from '../src/logic/claims';
import type { CaseData, PerkId } from '../src/types';

const SEEDS = 2000;
const PERKS: PerkId[] = ['autoclear', 'backup'];

const variants: [string, (seed: number) => CaseData][] = [
  ...[1, 2, 3, 4, 5].map(
    (n): [string, (seed: number) => CaseData] => [`事件${n}`, (s) => generateCase(n, s, PERKS)],
  ),
  ['デイリー', (s) => generateCase(4, s, [], { isDaily: true, dailyDate: '2026-01-01' })],
];

describe.each(variants)('%s の論理整合性', (_name, build) => {
  it('正解ペアは食い違い、本当のカード同士は食い違わない', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const c = build(seed);
      const byId = new Map(c.cards.map((card) => [card.id, card]));
      for (const p of c.contradictions) {
        expect(cardsConflict(byId.get(p.cardA)!, byId.get(p.cardB)!), `seed ${seed} ${p.id}`).toBe(true);
      }
      const truths = c.cards.filter((card) => !card.isLie);
      truths.forEach((a, i) => {
        for (const b of truths.slice(i + 1)) {
          expect(cardsConflict(a, b), `seed ${seed}: ${a.body} / ${b.body}`).toBe(false);
        }
      });
      expect(c.suspects.filter((s) => s.isCulprit)).toHaveLength(1);
      expect(c.cards.every((card) => !card.body.includes('undefined'))).toBe(true);
    }
  });
});
