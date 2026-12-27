// ランク戦: 道具も守りの予算も全員同じ。差がつくのは配分と読み解きだけ。
import type { Defense, Tools } from './battle';
import { CONTROL_IDS, REAL_HOSTS, TOOL_IDS } from './content';

export const RANKED_BUDGET = 18;
/** Lv2(2pt)で防げるか、素通しかの2択になる項目 */
export const stepOf = (key: string) => (/^(patch|password):|:(waf|mailfilter|edr)$/.test(key) ? 2 : 1);
export const START_RATING = 1000;
export const RANKED_TOOLS = Object.fromEntries(TOOL_IDS.map((t) => [t, 2])) as Tools;

export const DIVISIONS = [
  { color: '#b87333', name: 'ブロンズ', min: 0 }, { color: '#c0c8d4', name: 'シルバー', min: 1050 }, { color: '#f2c14e', name: 'ゴールド', min: 1150 },
  { color: '#5ad1c9', name: 'プラチナ', min: 1250 }, { color: '#6cb6ff', name: 'ダイヤ', min: 1400 }, { color: '#c99bff', name: 'マスター', min: 1600 },
] as const;
export const divisionOf = (rating: number) => [...DIVISIONS].reverse().find((d) => rating >= d.min) ?? DIVISIONS[0];

/** 月ごとのシーズン。新しい月には、差を半分に縮めてから始める */
export const seasonOf = (now: number) => new Date(now).toISOString().slice(0, 7);

export const layoutPoints = (d: Defense) =>
  REAL_HOSTS.reduce((n, h) => n + d.patch[h] + d.password[h], 0) + CONTROL_IDS.reduce((n, c) => n + d.controls[c], 0);

/** Elo方式。格上に勝つほど大きく上がる */
export function ratingChange(stars: number, attacker: number, defender: number): number {
  const expected = 1 / (1 + 10 ** ((defender - attacker) / 400));
  return Math.round(32 * (stars / 3 - expected));
}
