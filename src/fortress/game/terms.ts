// その対戦で攻撃側が使える道具と条件。端末内でもサーバーでも同じ。
import type { Tools } from './battle';
import { levelOf } from './progress';
import { DIVISIONS, RANKED_TOOLS, divisionOf } from './ranked';
import type { Mode, Player } from './rules';

export function raidTerms(p: Player, mode: Mode): { tools: Tools; grade: number; level: number } {
  if (mode !== 'ranked') return { tools: { ...p.tools }, grade: 0, level: levelOf(p.xp) };
  // ランク戦は道具も手口も全員同じ。違うのはランクの厳しさだけ
  return { tools: { ...RANKED_TOOLS }, grade: DIVISIONS.indexOf(divisionOf(p.rating)), level: 99 };
}
