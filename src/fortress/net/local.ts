// サーバーがないときの保存先。相手はCPUで、記録はこのブラウザの中だけ。
import { simulate, resultOf, type Action } from '../game/battle';
import { makeName } from '../game/league';
import { npcAttack, npcLayout, npcPlayer } from '../game/npc';
import { raidTerms } from '../game/terms';
import { apply, newPlayer, outcomeOf, refresh, settleAttacker, settleDefender, targetOf, type Mode, type Player, type Target } from '../game/rules';
import type { Backend, DefenseRecord, Raid } from './backend';

export const SAVE_KEY = 'ops-save';
const KEY = SAVE_KEY;
const LOG_MAX = 10;
/** この時間ごとに、CPUが1回攻めてくる */
const RAID_EVERY = 45 * 60_000;

interface Save { player: Player; log: DefenseRecord[]; raidedAt: number; seed: number }

export function localBackend(storage: Pick<Storage, 'getItem' | 'setItem'>, now: () => number = Date.now): Backend {
  const fresh = (): Save => ({ player: newPlayer('local', makeName(Math.random), now()), log: [], raidedAt: now(), seed: Math.floor(Math.random() * 1e9) });
  const load = (): Save => {
    try {
      const value = JSON.parse(storage.getItem(KEY) ?? 'null') as Save | null;
      return value?.player?.defense ? { ...value, player: refresh(value.player, now()) } : fresh();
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
    const raidSeed = save.seed++;
    const { player: foe, actions } = npcAttack(raidSeed, save.player);
    const battle = simulate(save.player.defense, foe.tools, actions, raidSeed);
    const outcome = outcomeOf(resultOf(battle), 'casual', targetOf(save.player), foe);
    save.log = [{ id: `d${save.seed}`, at: now(), attacker: foe.name, defense: save.player.defense, tools: foe.tools, actions, seed: raidSeed, grade: 0, level: 99, outcome }, ...save.log].slice(0, LOG_MAX);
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
    targets: (mode: Mode) => {
      offered = [-60, 0, 70].map((gap) => {
        const seed = save.seed++;
        const foe = npcPlayer(seed, Math.max(0, save.player.trophies + gap), now());
        if (mode === 'casual') return targetOf(foe, mode, true);
        // ランク戦のCPUは、同じ予算で守る
        return targetOf({ ...foe, rating: Math.max(800, save.player.rating + gap), layout: npcLayout(seed) }, mode, true);
      });
      write();
      return Promise.resolve(offered);
    },
    startRaid: (targetId) => {
      const target = offered.find((t) => t.id === targetId);
      if (!target) return Promise.reject(new Error('相手が見つかりません。もう一度探してください。'));
      const seed = save.seed++;
      pending = { id: `r${seed}`, target, seed: seed * 131, ...raidTerms(save.player, target.mode) };
      return Promise.resolve(pending);
    },
    finishRaid: (raidId, actions: Action[]) => {
      if (!pending || pending.id !== raidId) return Promise.reject(new Error('この攻撃は終了しています。'));
      const b = simulate(pending.target.defense, pending.tools, actions, pending.seed, pending);
      const outcome = outcomeOf(resultOf(b), pending.target.mode, pending.target, save.player);
      save.player = settleAttacker(save.player, outcome, now());
      pending = null;
      write();
      return Promise.resolve({ player: save.player, outcome });
    },
    defenses: () => Promise.resolve(save.log),
    ranking: () => Promise.resolve([]),
    challengeRanking: () => {
      const { name, challenge } = save.player;
      return Promise.resolve(challenge.best ? [{ place: 1, name, rating: challenge.best, me: true }] : []);
    },
  };
}
