import { generateCase, layoutBoardCards } from '../caseGen';
import { CREDIBILITY, SCORE, TOTAL_CASES, TURN_OVERFLOW } from '../constants';
import { createRng, dailySeedFromDate } from '../rng';
import type { AchievementId, ContradictionPair, RunState, Suspect } from '../types';
import { cardsConflict } from './claims';
import { caseRank } from './rank';

export function createRun(seed: number, dailyDate?: string): RunState {
  const daily = dailyDate !== undefined;
  const runSeed = daily ? dailySeedFromDate(dailyDate) : seed;
  const credibility = daily ? CREDIBILITY.daily : CREDIBILITY.campaign;
  return {
    mode: daily ? 'daily' : 'campaign',
    seed: runSeed,
    caseNum: 1,
    credibility,
    maxCredibility: credibility,
    score: 0,
    perks: [],
    solvedCases: 0,
    perfectCases: 0,
    totalWrongLinks: 0,
    currentCase: generateCase(daily ? 4 : 1, runSeed, [], { isDaily: daily, dailyDate }),
    phase: 'board',
    lastCleared: null,
    draftOptions: [],
  };
}

export type LinkResult =
  | { kind: 'ignored' | 'noTurns' | 'weakClash' }
  | { kind: 'wrong'; absorbed: boolean }
  | { kind: 'solved'; pair: ContradictionPair; unlocked: string[]; achievements: AchievementId[] };

export function linkCards(run: RunState, idA: string, idB: string): LinkResult {
  const c = run.currentCase;
  const a = c.cards.find((x) => x.id === idA);
  const b = c.cards.find((x) => x.id === idB);
  if (!a || !b || a === b) return { kind: 'ignored' };
  if (c.turnsLeft <= 0) return { kind: 'noTurns' };

  const joins = (p: ContradictionPair): boolean =>
    (p.cardA === idA && p.cardB === idB) || (p.cardA === idB && p.cardB === idA);
  if (c.contradictions.some((p) => p.solved && joins(p))) return { kind: 'ignored' };

  const pair = c.contradictions.find((p) => !p.solved && joins(p));
  if (!pair) {
    // 本当に食い違っているなら、決め手でなくてもペナルティは与えない
    if (cardsConflict(a, b)) return { kind: 'weakClash' };
    c.wrongLinksThisCase++;
    run.totalWrongLinks++;
    const absorbed = run.perks.includes('instinct') && c.wrongLinksThisCase === 1;
    if (!absorbed) c.turnsLeft = Math.max(0, c.turnsLeft - 1);
    return { kind: 'wrong', absorbed };
  }

  const gainTurn = (): void => {
    c.turnsLeft = Math.min(c.maxTurns + TURN_OVERFLOW, c.turnsLeft + 1);
  };
  const achievements: AchievementId[] = [];
  pair.solved = a.solved = b.solved = true;

  if (pair.clearsSuspectId) {
    const innocent = c.suspects.find((s) => s.id === pair.clearsSuspectId);
    if (innocent) innocent.cleared = true;
    gainTurn();
  } else {
    const target = c.suspects.find((s) => s.id === pair.targetSuspectId);
    if (target) target.brokenCount++;
  }
  if (pair.tag === 'accomplice') {
    gainTurn();
    run.score += SCORE.accompliceBonus;
    achievements.push('expose_accomplice');
  }
  if (pair.tag === 'forgery') achievements.push('catch_forgery');
  if (run.perks.includes('interrogate')) gainTurn();

  const unlocked = c.cards.filter((x) => !x.unlocked && x.layer === pair.unlocksLayer);
  unlocked.forEach((x) => (x.unlocked = true));
  if (unlocked.length > 0) layoutBoardCards(c.cards, createRng(c.seed + pair.unlocksLayer * 71));

  c.highlightedHintCardId = null;
  run.score += pair.isFatal ? SCORE.fatal : SCORE.contradiction;
  return { kind: 'solved', pair, unlocked: unlocked.map((x) => x.id), achievements };
}

export type AccuseResult =
  | { kind: 'ignored' }
  | { kind: 'wrong'; suspect: Suspect; gameOver: boolean }
  | { kind: 'caseClear' | 'runWon'; achievements: AchievementId[] };

export function accuse(run: RunState, suspectId: string): AccuseResult {
  const c = run.currentCase;
  const suspect = c.suspects.find((s) => s.id === suspectId);
  if (!suspect || suspect.cleared || run.phase !== 'board' || run.credibility <= 0) {
    return { kind: 'ignored' };
  }
  if (!suspect.isCulprit) {
    run.credibility--;
    suspect.cleared = true;
    return { kind: 'wrong', suspect, gameOver: run.credibility <= 0 };
  }

  const fatalSolved = c.contradictions.every((p) => !p.isFatal || p.solved);
  const perfect = c.wrongLinksThisCase === 0 && fatalSolved;
  // 当てずっぽうの告発が推理より高得点にならないように、決め手を暴いた時だけ加点する
  const turnsBonus = fatalSolved ? c.turnsLeft * SCORE.perTurnLeft : 0;
  const base = SCORE.solveBase + c.caseNum * SCORE.perCase;
  const multiplier = run.perks.includes('reputation') ? SCORE.reputationMultiplier : 1;
  const gained = Math.round((base + turnsBonus + (perfect ? SCORE.perfect : 0)) * multiplier);

  run.score += gained;
  run.solvedCases++;
  if (perfect) run.perfectCases++;
  const rank = caseRank(c);
  (run.ranks ??= []).push(rank);
  run.lastCleared = {
    caseNum: c.caseNum,
    culprit: suspect,
    scoreGained: gained,
    perfect,
    turnsBonus,
    rank,
    confession: fatalSolved ? c.confession : '',
  };

  const achievements: AchievementId[] = ['first_solve'];
  if (perfect) achievements.push('perfect_case');

  if (run.mode === 'daily') {
    achievements.push('daily_clear');
    return { kind: 'runWon', achievements };
  }
  if (c.caseNum >= TOTAL_CASES) {
    achievements.push('full_clear');
    if (run.totalWrongLinks === 0) achievements.push('zero_miss_run');
    return { kind: 'runWon', achievements };
  }
  run.phase = 'caseClear';
  return { kind: 'caseClear', achievements };
}
