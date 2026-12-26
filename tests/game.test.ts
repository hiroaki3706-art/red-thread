import { describe, expect, it } from 'vitest';
import { accuse, createRun, linkCards } from '../src/logic/game';
import type { RunState } from '../src/types';

const culpritId = (run: RunState): string => run.currentCase.suspects.find((s) => s.isCulprit)!.id;

describe('告発', () => {
  it('解決した事件をもう一度告発しても得点しない', () => {
    const run = createRun(123);
    expect(accuse(run, culpritId(run)).kind).toBe('caseClear');
    const score = run.score;
    expect(accuse(run, culpritId(run)).kind).toBe('ignored');
    expect(run.score).toBe(score);
  });

  it('決め手を暴かずに当てても残りターンは加点しない', () => {
    const run = createRun(123);
    accuse(run, culpritId(run));
    expect(run.lastCleared?.turnsBonus).toBe(0);
  });

  it('信頼度がなくなると終了する', () => {
    const run = createRun(0, '2026-01-01');
    const innocents = run.currentCase.suspects.filter((s) => !s.isCulprit);
    expect(accuse(run, innocents[0].id)).toMatchObject({ kind: 'wrong', gameOver: false });
    expect(accuse(run, innocents[1].id)).toMatchObject({ kind: 'wrong', gameOver: true });
    expect(accuse(run, culpritId(run)).kind).toBe('ignored');
  });
});

describe('赤い糸', () => {
  it('正解で次の層が開き、同じ組は二度数えない', () => {
    const run = createRun(123);
    const first = run.currentCase.contradictions[0];
    const result = linkCards(run, first.cardB, first.cardA);
    expect(result.kind === 'solved' && result.unlocked.length).toBe(2);
    expect(linkCards(run, first.cardA, first.cardB).kind).toBe('ignored');
    expect(run.currentCase.wrongLinksThisCase).toBe(0);
  });

  it('無関係な2枚はターンを消費する', () => {
    const run = createRun(123);
    const truths = run.currentCase.cards.filter((c) => !c.isLie && c.unlocked && c.kind === 'testimony');
    const before = run.currentCase.turnsLeft;
    expect(linkCards(run, truths[0].id, truths[1].id).kind).toBe('wrong');
    expect(run.currentCase.turnsLeft).toBe(before - 1);
  });
});
