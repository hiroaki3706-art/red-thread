// サーバーがないときの保存先。相手はCPUで、記録はこのブラウザの中だけ。
import { simulate, resultOf, type Action } from '../game/battle';
import { makeName } from '../game/league';
import { npcAttack, npcPlayer } from '../game/npc';
import { apply, lootOf, newPlayer, outcomeOf, settleAttacker, settleDefender, targetOf, type Player, type Target } from '../game/rules';
import type { Backend, DefenseRecord, Raid } from './backend';

const KEY = 'fortress-save';
const LOG_MAX = 10;
/** この時間ごとに、CPUが1回攻めてくる */
const RAID_EVERY = 45 * 60_000;

interface Save { player: Player; log: DefenseRecord[]; raidedAt: number; seed: number }

export function localBackend(storage: Pick<Storage, 'getItem' | 'setItem'>, now: () => number = Date.now): Backend {
  const fresh = (): Save => ({ player: newPlayer('local', makeName(Math.random), now()), log: [], raidedAt: now(), seed: Math.floor(Math.random() * 1e9) });
  const load = (): Save => {
    try {
      const value = JSON.parse(storage.getItem(KEY) ?? 'null') as Save | null;
      return value?.player?.base ? value : fresh();
    } catch {
      return fresh();
    }
  };
  const save = load();
  let pending: Raid | null = null;
  let offered: Target[] = [];
  const write = () => {
    try {
      storage.setItem(KEY, JSON.stringify(save));
    } catch (error) {
      console.warn('Could not save the game', error);
    }
  };

  /** 留守の間の攻撃を1回だけ起こす */
  const visitor = () => {
    if (now() - save.raidedAt < RAID_EVERY || now() < save.player.shieldUntil) return;
    const { player: foe, actions } = npcAttack(save.seed++, save.player);
    const b = simulate(save.player.base, foe.levels, foe.army, actions);
    const outcome = outcomeOf(resultOf(b), lootOf(save.player), foe.trophies, save.player.trophies);
    save.log = [{ id: `d${save.seed}`, at: now(), attacker: foe.name, base: save.player.base, levels: foe.levels, army: foe.army, actions, outcome }, ...save.log].slice(0, LOG_MAX);
    save.player = settleDefender(save.player, outcome, now());
    save.raidedAt = now();
  };

  return {
    online: false,
    me: () => {
      visitor();
      write();
      return Promise.resolve(save.player);
    },
    command: (command) => {
      const result = apply(save.player, command, now());
      save.player = result.player;
      write();
      return Promise.resolve(result);
    },
    targets: () => {
      offered = [-60, 0, 70].map((gap) => targetOf(npcPlayer(save.seed++, Math.max(0, save.player.trophies + gap), now()), true));
      write();
      return Promise.resolve(offered);
    },
    startRaid: (targetId) => {
      const target = offered.find((t) => t.id === targetId);
      if (!target) return Promise.reject(new Error('相手が見つかりません。もう一度探してください。'));
      pending = { id: `r${save.seed++}`, target, levels: { ...save.player.levels }, army: { ...save.player.army } };
      return Promise.resolve(pending);
    },
    finishRaid: (raidId, actions: Action[]) => {
      if (!pending || pending.id !== raidId) return Promise.reject(new Error('この攻撃は終了しています。'));
      const b = simulate(pending.target.base, pending.levels, pending.army, actions);
      const outcome = outcomeOf(resultOf(b), pending.target.loot, save.player.trophies, pending.target.trophies);
      save.player = settleAttacker(save.player, outcome);
      pending = null;
      write();
      return Promise.resolve({ player: save.player, outcome });
    },
    defenses: () => Promise.resolve(save.log),
    ranking: () => Promise.resolve([]),
  };
}
