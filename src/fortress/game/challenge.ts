// 今週の標的: 全員が同じ会社を同じ道具で攻め、静かさと奪った量を競う。月曜(日本時間)に入れ替わる。
import { createBattle, resultOf, simulate, type Action, type Battle, type Result } from './battle';
import { weekOf } from './missions';
import { npcLayout } from './npc';
import { RANKED_TOOLS } from './ranked';

/** 選択肢は5つ(ゴールド相当) */
const GRADE = 2;
export const CHALLENGE_REWARD = { coins: 500, xp: 150 };

export interface ChallengeRecord { week: string; best: number; percent: number; trace: number; stars: number; tries: number }

export const dayOf = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
export const challengeWeek = (now: number) => weekOf(dayOf(now));
export const freshRecord = (week: string): ChallengeRecord => ({ week, best: 0, percent: 0, trace: 0, stars: 0, tries: 0 });

const seedOf = (week: string) => [...week].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1_000_003, 7);

export function challengeOf(week: string) {
  const seed = seedOf(week);
  return { defense: npcLayout(seed), tools: RANKED_TOOLS, seed, grade: GRADE };
}

export function challengeBattle(week: string): Battle {
  const c = challengeOf(week);
  return createBattle(c.defense, c.tools, c.seed, c);
}

/** 追跡されたら0点。星、奪った割合、静かさの順に重い */
export const scoreOf = (r: Result): number => (r.caught || !r.percent ? 0 : r.stars * 1000 + r.percent * 10 + (100 - r.trace));

export function challengeResult(week: string, actions: Action[]): Result {
  const c = challengeOf(week);
  return resultOf(simulate(c.defense, c.tools, actions, c.seed, c));
}
