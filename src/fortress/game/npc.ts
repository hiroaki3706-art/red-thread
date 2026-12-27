// CPUの守りと、CPUの攻撃。相手が少ないときや、サーバーがないときに使う。
import { createRng, shuffled } from '../../logic/rules';
import { GRID, UNITS, UNIT_IDS, type BuildingId, type UnitId } from './content';
import { isEdge, type Action, type Building } from './battle';
import { makeName } from './league';
import { armySize, capacity, newPlayer, type Player } from './rules';

/** トロフィーに見合った強さの守りを作る */
export function npcPlayer(seed: number, trophies: number, now: number): Player {
  const random = createRng(seed);
  const strength = Math.min(5, Math.floor(trophies / 100));
  const core = strength >= 4 ? 3 : strength >= 2 ? 2 : 1;
  const lv = () => Math.max(1, Math.min(core, 1 + Math.floor(random() * (strength / 2 + 0.5))));
  const inner = shuffled(Array.from({ length: GRID * GRID }, (_, i) => [i % GRID, Math.floor(i / GRID)] as [number, number])
    .filter(([x, y]) => !isEdge(x, y) && !(x === 4 && y === 4)), random);
  // 大事なものほど中心の近くに置く
  const ring = (min: number, max: number) => {
    const at = inner.findIndex(([x, y]) => { const d = Math.max(Math.abs(x - 4), Math.abs(y - 4)); return d >= min && d <= max; });
    return inner.splice(Math.max(0, at), 1)[0];
  };
  const base: Building[] = [{ id: 1, type: 'core', level: core, x: 4, y: 4 }];
  const place = (type: BuildingId, n: number, min: number, max: number) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = ring(min, max);
      base.push({ id: base.length + 1, type, level: lv(), x, y });
    }
  };
  place('vault', strength === 0 ? 1 : core, 1, 1);
  place('antivirus', strength === 0 ? 1 : core + 1, 1, 2);
  place('edr', core - 1, 1, 2);
  place('ids', strength >= 1 ? 1 : 0, 1, 2);
  place('honeypot', core - 1, 2, 3);
  place('firewall', Math.min(4 + strength * 3, 4 + core * 4), 2, 2);
  place('sandbox', Math.min(core, strength), 2, 3);
  return { ...newPlayer(`npc-${seed}`, `CPU ${makeName(random)}`, now), trophies, base, coins: 300 + strength * 400 };
}

/** 一か所にまとめて送り込む、単純な攻撃 */
export function npcAttack(seed: number, defender: Player): { player: Player; actions: Action[] } {
  const random = createRng(seed);
  const trophies = Math.max(0, defender.trophies + Math.floor(random() * 80) - 40);
  const player = npcPlayer(seed + 1, trophies, 0);
  const army = { worm: 0, trojan: 0, spyware: 0, ransom: 0, ddos: 0 };
  const order: UnitId[] = ['trojan', 'ransom', 'ddos', 'spyware', 'worm'];
  for (let i = 0; armySize(army) < capacity(player.base) && i < 40; i++) {
    const id = order[i % order.length];
    if (armySize(army) + UNITS[id].size <= capacity(player.base)) army[id]++;
  }
  player.army = army;
  const side = Math.floor(random() * 4);
  const spot = 1 + Math.floor(random() * (GRID - 2));
  let t = 0;
  const actions = order.filter((id) => UNIT_IDS.includes(id)).flatMap((unit) => Array.from({ length: army[unit] }, () => {
    const offset = Math.max(0, Math.min(GRID - 1, spot + Math.floor(random() * 3) - 1));
    const [x, y] = [[offset, 0], [GRID - 1, offset], [offset, GRID - 1], [0, offset]][side];
    t += 4;
    return { t, unit, x, y };
  }));
  return { player, actions };
}
