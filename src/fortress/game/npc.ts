// CPUの守りと、CPUの攻撃。相手が少ないときや、サーバーがないときに使う。
import { createRng, shuffled } from '../../logic/rules';
import type { Action } from './battle';
import { CONTROL_IDS, MAX_LEVEL, REAL_HOSTS, TOOL_IDS } from './content';
import { makeName } from './league';
import { LAYOUT_KEYS, emptyDefense, newPlayer, type Player } from './rules';
import { RANKED_BUDGET, stepOf } from './ranked';
import type { Defense } from './battle';
import { solve } from './solver';

/** トロフィーに見合った強さの守りとツールを持つ相手を作る */
function spread(random: () => number, budget: number): Defense {
  const defense = emptyDefense();
  const slots = [
    ...REAL_HOSTS.flatMap((h) => [() => defense.patch[h]++, () => defense.password[h]++]),
    ...CONTROL_IDS.map((c) => () => defense.controls[c]++),
  ];
  const left = slots.map(() => MAX_LEVEL);
  for (let used = 0; used < budget;) {
    const i = Math.floor(random() * slots.length);
    if (!left[i]) continue;
    left[i]--;
    slots[i]();
    used++;
  }
  return defense;
}

/** ランク戦のCPUの守り。予算と選び方は人と同じ */
export function npcLayout(seed: number): Defense {
  const random = createRng(seed * 3 + 7);
  const defense = emptyDefense();
  let left = RANKED_BUDGET;
  for (const key of shuffled(LAYOUT_KEYS.filter((k) => k !== 'controls:backup'), random)) {
    const [group, name] = key.split(':') as ['patch' | 'password' | 'controls', string];
    const size = stepOf(key) === 2 ? 2 : 1 + Math.floor(random() * 3);
    if (size > left) continue;
    (defense[group] as Record<string, number>)[name] = size;
    left -= size;
  }
  return defense;
}

/** トロフィーに見合った強さの守りとツールを持つ相手を作る */
export function npcPlayer(seed: number, trophies: number, now: number): Player {
  const random = createRng(seed);
  const defense = spread(random, Math.min(63, 4 + Math.floor(trophies / 14)));
  const player = { ...newPlayer(`npc-${seed}`, `CPU ${makeName(random)}`, now), trophies, defense, coins: 300 + trophies * 3 };
  for (const t of TOOL_IDS) player.tools[t] = Math.min(MAX_LEVEL, 1 + Math.floor(trophies / 250 + random() * 0.4));
  return player;
}

/** CPUが攻めてくる。一度だけ見当違いの手を打つので、記録にも粗が出る */
export function npcAttack(seed: number, defender: Player, defense = defender.defense, raidSeed = seed): { player: Player; actions: Action[] } {
  const random = createRng(seed);
  const trophies = Math.max(0, defender.trophies + Math.floor(random() * 80) - 40);
  const player = npcPlayer(seed + 1, trophies, 0);
  // CPUはゼロデイを持たないので、守りを固めれば防げる
  const actions = solve(defense, player.tools, 0, raidSeed);
  const blind: Action[] = [{ type: 'scan', host: 'web' }, { type: random() < 0.5 ? 'crack' : 'exploit', host: 'web', choice: 0 }];
  return { player, actions: actions.length ? actions : blind };
}
