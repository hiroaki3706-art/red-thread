// プレイヤーの持ち物と、できる操作。端末内でもサーバーでも同じ決まりを使う。
import { ACTION_IDS, MAX_ACTIONS, type Action, type Defense, type Result, type Tools } from './battle';
import { CONTROL_IDS, HOST_IDS, MAX_LEVEL, REAL_HOSTS, TOOL_IDS, type ControlId, type RealHost, type ToolId } from './content';
import { makeName } from './league';

export interface Player {
  id: string;
  name: string;
  trophies: number;
  coins: number;
  defense: Defense;
  tools: Tools;
  /** 稼働収益を最後に受け取った時刻 */
  collectedAt: number;
  /** この時刻まで、他の人から攻撃されない */
  shieldUntil: number;
}

export type Command =
  | { type: 'harden'; host: RealHost; stat: 'patch' | 'password' }
  | { type: 'control'; control: ControlId }
  | { type: 'tool'; tool: ToolId }
  | { type: 'collect' }
  | { type: 'rename' };

const HOUR = 3_600_000;
const INCOME_PER_HOUR = 40;
const INCOME_CAP_HOURS = 12;
const SHIELD_HOURS = 6;
const DEFENSE_COSTS = [120, 300, 700];
const TOOL_COSTS = [250, 600];

export const defenseCost = (level: number): number | null => (level >= MAX_LEVEL ? null : DEFENSE_COSTS[level]);
export const toolCost = (level: number): number | null => (level >= MAX_LEVEL ? null : TOOL_COSTS[level - 1]);
/** 守りに積んだレベルの合計 */
export const points = (d: Defense): number =>
  REAL_HOSTS.reduce((n, h) => n + d.patch[h] + d.password[h], 0) + CONTROL_IDS.reduce((n, c) => n + d.controls[c], 0);
export const income = (p: Player, now: number): number =>
  Math.floor(Math.min(INCOME_CAP_HOURS, Math.max(0, now - p.collectedAt) / HOUR) * INCOME_PER_HOUR * (1 + points(p.defense) / 12));

export const emptyDefense = (): Defense => ({
  patch: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Record<RealHost, number>,
  password: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Record<RealHost, number>,
  controls: Object.fromEntries(CONTROL_IDS.map((c) => [c, 0])) as Record<ControlId, number>,
});

export function newPlayer(id: string, name: string, now: number): Player {
  const defense = emptyDefense();
  defense.patch.web = 1;
  defense.password.admin = 1;
  defense.password.db = 1;
  return {
    id, name, trophies: 0, coins: 500, defense,
    tools: Object.fromEntries(TOOL_IDS.map((t) => [t, 1])) as Tools,
    collectedAt: now, shieldUntil: 0,
  };
}

export function apply(player: Player, command: Command, now: number): { player: Player; error: string } {
  const p: Player = structuredClone(player);
  const no = (error: string) => ({ player, error });
  const buy = (cost: number | null, raise: () => void) => {
    if (cost === null) return 'これ以上は強化できません。';
    if (p.coins < cost) return 'コインが足りません。攻撃や稼働収益で集めましょう。';
    p.coins -= cost;
    raise();
    return '';
  };
  let error = '';
  switch (command.type) {
    case 'harden': {
      const { host, stat } = command;
      error = buy(defenseCost(p.defense[stat][host]), () => p.defense[stat][host]++);
      break;
    }
    case 'control':
      error = buy(defenseCost(p.defense.controls[command.control]), () => p.defense.controls[command.control]++);
      break;
    case 'tool':
      error = buy(toolCost(p.tools[command.tool]), () => p.tools[command.tool]++);
      break;
    case 'collect': {
      const gain = income(p, now);
      if (!gain) return no('まだ受け取れる収益がありません。');
      p.coins += gain;
      p.collectedAt = now;
      break;
    }
    case 'rename':
      p.name = makeName(Math.random);
      break;
    default: return no('その操作はできません。');
  }
  return error ? no(error) : { player: p, error: '' };
}

/** 狙える相手 */
export interface Target { id: string; name: string; trophies: number; defense: Defense; loot: number; cpu: boolean }

/** 盗まれるのは持ちコインの2割まで。初心者からも少しは取れるようにする */
export const lootOf = (p: Player): number => Math.min(2000, Math.floor(p.coins * 0.2) + 150 + points(p.defense) * 15);

export const targetOf = (p: Player, cpu = false): Target => ({ id: p.id, name: p.name, trophies: p.trophies, defense: p.defense, loot: lootOf(p), cpu });

export interface Outcome { result: Result; coins: number; trophies: number }

export function outcomeOf(result: Result, loot: number, attackerTrophies: number, defenderTrophies: number): Outcome {
  const gap = Math.max(-8, Math.min(8, Math.round((defenderTrophies - attackerTrophies) / 30)));
  const trophies = result.stars ? Math.max(3, result.stars * 10 + gap) : Math.min(-3, -12 + gap);
  return { result, coins: Math.round(loot * result.looted), trophies };
}

const addTrophies = (p: Player, n: number) => Math.max(0, p.trophies + n);

export const settleAttacker = (p: Player, o: Outcome): Player => ({ ...p, coins: p.coins + o.coins, trophies: addTrophies(p, o.trophies), shieldUntil: 0 });

export function settleDefender(p: Player, o: Outcome, now: number): Player {
  return {
    ...p,
    coins: Math.max(0, p.coins - Math.min(o.coins, Math.floor(p.coins * 0.2))),
    trophies: addTrophies(p, -o.trophies),
    shieldUntil: o.result.stars ? now + SHIELD_HOURS * HOUR : p.shieldUntil,
  };
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const oneOf = (list: readonly string[], v: unknown) => typeof v === 'string' && list.includes(v);

/** 通信で届いた操作の列を、形を確かめてから使う */
export const isActions = (value: unknown): value is Action[] =>
  Array.isArray(value) && value.length <= MAX_ACTIONS && value.every((a) => object(a) && oneOf(ACTION_IDS, a.type) && oneOf(HOST_IDS, a.host));

export function isCommand(value: unknown): value is Command {
  if (!object(value)) return false;
  switch (value.type) {
    case 'harden': return oneOf(REAL_HOSTS, value.host) && (value.stat === 'patch' || value.stat === 'password');
    case 'control': return oneOf(CONTROL_IDS, value.control);
    case 'tool': return oneOf(TOOL_IDS, value.tool);
    case 'collect':
    case 'rename': return true;
    default: return false;
  }
}
