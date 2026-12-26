import { generateCase, layoutBoardCards } from '../caseGen';
import { CREDIBILITY, SCORE, TOTAL_CASES, TURN_OVERFLOW } from '../constants';
import { createRng, dailySeedFromDate } from '../rng';
import type { AchievementId, CaseData, ContradictionPair, RunState, Suspect } from '../types';
import { cardsConflict } from './claims';
import { clueTrait, mastermindOf } from './mastermind';
import { caseRank, demote } from './rank';
import { SHOWDOWN_MAX_MISSES, breaksRetort, showdownChoices, showdownRounds } from './showdown';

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

export type ClearResult = { kind: 'caseClear' | 'runWon'; achievements: AchievementId[] };

export type AccuseResult =
  | { kind: 'ignored' }
  | { kind: 'wrong'; suspect: Suspect; gameOver: boolean }
  | { kind: 'showdown' }
  | ClearResult;

const fatalSolved = (c: CaseData): boolean => c.contradictions.every((p) => !p.isFatal || p.solved);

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
  // 決め手を押さえていれば、自白をかけた最終対決に入る
  if (fatalSolved(c) && showdownRounds(c).length > 0) {
    run.phase = 'showdown';
    run.showdown = { round: 0, misses: 0 };
    return { kind: 'showdown' };
  }
  return finishCase(run, { confessed: fatalSolved(c), bonus: 0 });
}

export type PresentResult =
  | { kind: 'ignored' }
  | { kind: 'hit' | 'miss' }
  | (ClearResult & { confessed: boolean });

export function presentEvidence(run: RunState, cardId: string): PresentResult {
  const c = run.currentCase;
  const duel = run.showdown;
  const rounds = showdownRounds(c);
  const card = showdownChoices(c).find((x) => x.id === cardId);
  if (run.phase !== 'showdown' || !duel || !card) return { kind: 'ignored' };

  const finish = (confessed: boolean): PresentResult => {
    const bonus = duel.round * SCORE.showdownHit;
    run.showdown = undefined;
    return { ...finishCase(run, { confessed, bonus }), confessed };
  };
  if (!breaksRetort(c, rounds[duel.round], card)) {
    duel.misses++;
    return duel.misses >= SHOWDOWN_MAX_MISSES ? finish(false) : { kind: 'miss' };
  }
  duel.round++;
  return duel.round >= rounds.length ? finish(true) : { kind: 'hit' };
}

function finishCase(run: RunState, outcome: { confessed: boolean; bonus: number }): ClearResult {
  const c = run.currentCase;
  const culprit = c.suspects.find((s) => s.isCulprit) as Suspect;
  const solvedFatal = fatalSolved(c);
  const perfect = c.wrongLinksThisCase === 0 && solvedFatal;
  // 当てずっぽうの告発が推理より高得点にならないように、決め手を暴いた時だけ加点する
  const turnsBonus = solvedFatal ? c.turnsLeft * SCORE.perTurnLeft : 0;
  const base = SCORE.solveBase + c.caseNum * SCORE.perCase + outcome.bonus;
  const multiplier = run.perks.includes('reputation') ? SCORE.reputationMultiplier : 1;
  const gained = Math.round((base + turnsBonus + (perfect ? SCORE.perfect : 0)) * multiplier);

  run.score += gained;
  run.solvedCases++;
  if (run.mode === 'campaign' && outcome.confessed) {
    const clues = (run.clues ??= []);
    clues.push(clueTrait(run.seed, clues.length));
  }
  if (perfect) run.perfectCases++;
  // 決め手があるのに自白を取れなかった場合は一段下げる
  const rank = solvedFatal && !outcome.confessed ? demote(caseRank(c)) : caseRank(c);
  (run.ranks ??= []).push(rank);
  run.lastCleared = {
    caseNum: c.caseNum,
    culprit,
    scoreGained: gained,
    perfect,
    turnsBonus,
    rank,
    confession: outcome.confessed ? c.confession : '',
  };

  const achievements: AchievementId[] = ['first_solve'];
  if (perfect) achievements.push('perfect_case');

  if (run.mode === 'daily') {
    achievements.push('daily_clear');
    return { kind: 'runWon', achievements };
  }
  if (c.caseNum >= TOTAL_CASES) {
    // 手がかりがあれば、最後に黒幕を推理する
    if (run.clues?.length) run.phase = 'mastermind';
    achievements.push('full_clear');
    if (run.totalWrongLinks === 0) achievements.push('zero_miss_run');
    return { kind: 'runWon', achievements };
  }
  run.phase = 'caseClear';
  return { kind: 'caseClear', achievements };
}

export function accuseMastermind(run: RunState, initials: string): { caught: boolean } | null {
  if (run.phase !== 'mastermind' || run.mastermindCaught !== undefined) return null;
  const caught = mastermindOf(run.seed).initials === initials;
  run.mastermindCaught = caught;
  if (caught) run.score += SCORE.mastermind;
  return { caught };
}
