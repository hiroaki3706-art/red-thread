// プレイヤーの持ち物と、できる操作。端末内でもサーバーでも同じ決まりを使う。
import { MAX_TICKS, inGrid, isEdge, type Action, type Army, type Building, type Result, type UnitLevels } from './battle';
import { ABILITIES, BUILDINGS, BUILDING_IDS, MAX_LEVEL, UNITS, UNIT_IDS, type BuildingId, type UnitId } from './content';

export interface Player {
  id: string;
  name: string;
  trophies: number;
  coins: number;
  base: Building[];
  levels: UnitLevels;
  army: Army;
  nextId: number;
  /** 稼働収益を最後に受け取った時刻 */
  collectedAt: number;
  /** この時刻まで、他の人から攻撃されない */
  shieldUntil: number;
}

export type Command =
  | { type: 'build'; building: BuildingId; x: number; y: number }
  | { type: 'upgrade'; id: number }
  | { type: 'move'; id: number; x: number; y: number }
  | { type: 'research'; unit: UnitId }
  | { type: 'army'; unit: UnitId; delta: 1 | -1 }
  | { type: 'collect' };

const HOUR = 3_600_000;
const INCOME_PER_HOUR = 40;
const INCOME_CAP_HOURS = 12;
const SHIELD_HOURS = 6;
const MAX_ACTIONS = 80;
const RESEARCH_COSTS = [250, 600];

export const coreLevel = (base: Building[]): number => base.find((b) => b.type === 'core')?.level ?? 1;
export const capacity = (base: Building[]): number => 10 + coreLevel(base) * 6;
export const armySize = (army: Army): number => UNIT_IDS.reduce((sum, id) => sum + army[id] * UNITS[id].size, 0);
export const countOf = (base: Building[], type: BuildingId): number => base.filter((b) => b.type === type).length;
export const limitOf = (base: Building[], type: BuildingId): number => BUILDINGS[type].limit[coreLevel(base) - 1];
export const upgradeCost = (b: Building): number | null => (b.level >= MAX_LEVEL ? null : BUILDINGS[b.type].cost * (b.level === 1 ? 2 : 5));
export const researchCost = (lv: number): number | null => (lv >= MAX_LEVEL ? null : RESEARCH_COSTS[lv - 1]);
export const income = (p: Player, now: number): number =>
  Math.floor(Math.min(INCOME_CAP_HOURS, Math.max(0, now - p.collectedAt) / HOUR) * INCOME_PER_HOUR * coreLevel(p.base));

/** 最初の守り。中央に管理サーバー、となりにデータ庫 */
function starterBase(): Building[] {
  const list: [BuildingId, number, number][] = [
    ['core', 4, 4], ['vault', 4, 3], ['antivirus', 3, 4], ['antivirus', 5, 4], ['ids', 5, 5], ['sandbox', 4, 6],
    ['firewall', 3, 3], ['firewall', 5, 3], ['firewall', 3, 5], ['firewall', 4, 2],
  ];
  return list.map(([type, x, y], i) => ({ id: i + 1, type, level: 1, x, y }));
}

export function newPlayer(id: string, name: string, now: number): Player {
  return {
    id, name, trophies: 0, coins: 500, base: starterBase(), nextId: 20,
    levels: { worm: 1, trojan: 1, spyware: 1, ransom: 1, ddos: 1 },
    army: { worm: 3, trojan: 1, spyware: 1, ransom: 0, ddos: 0 },
    collectedAt: now, shieldUntil: 0,
  };
}

/** 設備を置けるのは内側のマスで、何もない所だけ */
export const isFree = (base: Building[], x: number, y: number, self = -1): boolean =>
  inGrid(x, y) && !isEdge(x, y) && !base.some((b) => b.id !== self && b.x === x && b.y === y);

export function apply(player: Player, command: Command, now: number): { player: Player; error: string } {
  const p: Player = structuredClone(player);
  const no = (error: string) => ({ player, error });
  const pay = (cost: number) => {
    if (p.coins < cost) return false;
    p.coins -= cost;
    return true;
  };
  switch (command.type) {
    case 'build': {
      const spec = BUILDINGS[command.building];
      if (!spec) return no('その設備はありません。');
      if (countOf(p.base, command.building) >= limitOf(p.base, command.building)) return no('これ以上は置けません。管理サーバーを強化すると増やせます。');
      if (!isFree(p.base, command.x, command.y)) return no('そこには置けません。内側の空いたマスを選んでください。');
      if (!pay(spec.cost)) return no('コインが足りません。攻撃や稼働収益で集めましょう。');
      p.base.push({ id: p.nextId++, type: command.building, level: 1, x: command.x, y: command.y });
      break;
    }
    case 'upgrade': {
      const b = p.base.find((s) => s.id === command.id);
      const cost = b && upgradeCost(b);
      if (!b || cost === null || cost === undefined) return no('これ以上は強化できません。');
      if (b.type !== 'core' && b.level >= coreLevel(p.base)) return no('先に管理サーバーを強化してください。');
      if (!pay(cost)) return no('コインが足りません。');
      b.level++;
      break;
    }
    case 'move': {
      const b = p.base.find((s) => s.id === command.id);
      if (!b || !isFree(p.base, command.x, command.y, command.id)) return no('そこには動かせません。');
      b.x = command.x;
      b.y = command.y;
      break;
    }
    case 'research': {
      const cost = UNIT_IDS.includes(command.unit) ? researchCost(p.levels[command.unit]) : null;
      if (cost === null) return no('これ以上は強化できません。');
      if (p.levels[command.unit] >= coreLevel(p.base) + 1) return no('先に管理サーバーを強化してください。');
      if (!pay(cost)) return no('コインが足りません。');
      p.levels[command.unit]++;
      break;
    }
    case 'army': {
      if (!UNIT_IDS.includes(command.unit) || (command.delta !== 1 && command.delta !== -1)) return no('編成できません。');
      p.army[command.unit] += command.delta;
      if (p.army[command.unit] < 0) return no('0より少なくはできません。');
      if (armySize(p.army) > capacity(p.base)) return no('編成の枠がいっぱいです。');
      break;
    }
    case 'collect': {
      const gain = income(p, now);
      if (!gain) return no('まだ受け取れる収益がありません。');
      p.coins += gain;
      p.collectedAt = now;
      break;
    }
    default: return no('その操作はできません。');
  }
  return { player: p, error: '' };
}

/** 狙える相手の見えるところ */
export interface Target { id: string; name: string; trophies: number; base: Building[]; loot: number; cpu: boolean }

/** 盗まれるのは持ちコインの2割まで。初心者からも少しは取れるようにする */
export const lootOf = (p: Player): number => Math.min(2000, Math.floor(p.coins * 0.2) + coreLevel(p.base) * 80);

export const targetOf = (p: Player, cpu = false): Target => ({ id: p.id, name: p.name, trophies: p.trophies, base: p.base, loot: lootOf(p), cpu });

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

/** 通信で届いた操作の列を、形を確かめてから使う */
export function isActions(value: unknown): value is Action[] {
  if (!Array.isArray(value) || value.length > MAX_ACTIONS) return false;
  let last = 0;
  return value.every((a: unknown) => {
    if (typeof a !== 'object' || a === null) return false;
    const v = a as Record<string, unknown>;
    const ordered = Number.isInteger(v.t) && (v.t as number) >= last && (v.t as number) <= MAX_TICKS;
    if (ordered) last = v.t as number;
    const what = 'unit' in v ? UNIT_IDS.includes(v.unit as UnitId) : typeof v.ability === 'string' && v.ability in ABILITIES;
    return ordered && what && Number.isInteger(v.x) && Number.isInteger(v.y);
  });
}

export function isCommand(value: unknown): value is Command {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  const int = (v: unknown) => Number.isInteger(v);
  switch (c.type) {
    case 'build': return BUILDING_IDS.includes(c.building as BuildingId) && int(c.x) && int(c.y);
    case 'upgrade': return int(c.id);
    case 'move': return int(c.id) && int(c.x) && int(c.y);
    case 'research': return UNIT_IDS.includes(c.unit as UnitId);
    case 'army': return UNIT_IDS.includes(c.unit as UnitId) && (c.delta === 1 || c.delta === -1);
    case 'collect': return true;
    default: return false;
  }
}
