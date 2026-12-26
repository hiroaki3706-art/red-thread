import { describe, expect, it } from 'vitest';
import { generateCase } from '../src/caseGen';
import { SUSPECT_POOL } from '../src/data';
import { clueTrait, mastermindOf, traitsOf } from '../src/logic/mastermind';
import { accuse, accuseMastermind, createRun, linkCards, presentEvidence } from '../src/logic/game';
import { breaksRetort, showdownChoices, showdownRounds } from '../src/logic/showdown';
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

describe('黒幕', () => {
  it('5つの手がかりで黒幕が一人に絞れ、どの事件の犯人でもない', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const boss = mastermindOf(seed);
      const truth = traitsOf(boss.initials);
      const clues = [0, 1, 2, 3, 4].map((i) => clueTrait(seed, i));
      expect(new Set(clues).size).toBe(5);
      const matches = SUSPECT_POOL.filter((s) => clues.every((i) => traitsOf(s.initials)[i] === truth[i]));
      expect(matches.map((s) => s.initials)).toEqual([boss.initials]);
      for (let n = 1; n <= 5; n++) {
        expect(generateCase(n, seed, []).suspects.find((s) => s.isCulprit)!.initials).not.toBe(boss.initials);
      }
    }
  });

  it('告発は一度だけ加点される', () => {
    const run = createRun(123);
    run.phase = 'mastermind';
    expect(accuseMastermind(run, mastermindOf(123).initials)).toEqual({ caught: true });
    const score = run.score;
    expect(accuseMastermind(run, mastermindOf(123).initials)).toBeNull();
    expect(run.score).toBe(score);
  });
});

describe('最終対決', () => {
  const reachShowdown = (): RunState => {
    const run = createRun(123);
    for (const p of run.currentCase.contradictions) linkCards(run, p.cardA, p.cardB);
    expect(accuse(run, culpritId(run)).kind).toBe('showdown');
    return run;
  };
  const pick = (run: RunState, correct: boolean): string => {
    const c = run.currentCase;
    const pair = showdownRounds(c)[run.showdown!.round];
    return showdownChoices(c).find((x) => breaksRetort(c, pair, x) === correct)!.id;
  };

  it('反論を全部崩すと自白してSになる', () => {
    const run = reachShowdown();
    expect(presentEvidence(run, pick(run, true)).kind).toBe('hit');
    expect(presentEvidence(run, pick(run, true))).toMatchObject({ kind: 'caseClear', confessed: true });
    expect(run.lastCleared?.rank).toBe('S');
    expect(run.lastCleared?.confession).toBeTruthy();
  });

  it('2回外すと黙秘され、ランクが下がる', () => {
    const run = reachShowdown();
    expect(presentEvidence(run, pick(run, false)).kind).toBe('miss');
    expect(presentEvidence(run, pick(run, false))).toMatchObject({ confessed: false });
    expect(run.lastCleared?.rank).toBe('A');
    expect(presentEvidence(run, 'c1').kind).toBe('ignored');
  });

  it('どの事件でも各反論を崩せる証拠がある', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const run = createRun(seed);
      for (const p of run.currentCase.contradictions) linkCards(run, p.cardA, p.cardB);
      const c = run.currentCase;
      expect(showdownRounds(c)).toHaveLength(2);
      for (const p of showdownRounds(c)) {
        expect(showdownChoices(c).some((x) => breaksRetort(c, p, x)), `seed ${seed}`).toBe(true);
      }
    }
  });
});
