// CPUの守りと、CPUの攻撃。相手が少ないときや、サーバーがないときに使う。
import { createRng } from '../../logic/rules';
import type { Action } from './battle';
import { CONTROL_IDS, MAX_LEVEL, REAL_HOSTS, TOOL_IDS } from './content';
import { makeName } from './league';
import { emptyDefense, newPlayer, type Player } from './rules';
import { solve } from './solver';

/** トロフィーに見合った強さの守りとツールを持つ相手を作る */
export function npcPlayer(seed: number, trophies: number, now: number): Player {
  const random = createRng(seed);
  const defense = emptyDefense();
  const slots = [
    ...REAL_HOSTS.flatMap((h) => [() => defense.patch[h]++, () => defense.password[h]++]),
    ...CONTROL_IDS.map((c) => () => defense.controls[c]++),
  ];
  const left = slots.map(() => MAX_LEVEL);
  const budget = Math.min(slots.length * MAX_LEVEL, 4 + Math.floor(trophies / 14));
  for (let used = 0; used < budget;) {
    const i = Math.floor(random() * slots.length);
    if (!left[i]) continue;
    left[i]--;
    slots[i]();
    used++;
  }
  const player = { ...newPlayer(`npc-${seed}`, `CPU ${makeName(random)}`, now), trophies, defense, coins: 300 + trophies * 3 };
  for (const t of TOOL_IDS) player.tools[t] = Math.min(MAX_LEVEL, 1 + Math.floor(trophies / 250 + random() * 0.4));
  return player;
}

/** CPUが攻めてくる。一度だけ見当違いの手を打つので、記録にも粗が出る */
export function npcAttack(seed: number, defender: Player): { player: Player; actions: Action[] } {
  const random = createRng(seed);
  const trophies = Math.max(0, defender.trophies + Math.floor(random() * 80) - 40);
  const player = npcPlayer(seed + 1, trophies, 0);
  // CPUはゼロデイを持たないので、守りを固めれば防げる
  const actions = solve(defender.defense, player.tools, 0);
  const blind: Action[] = [{ type: 'scan', host: 'web' }, { type: random() < 0.5 ? 'crack' : 'exploit', host: 'web' }];
  return { player, actions: actions.length ? actions : blind };
}
