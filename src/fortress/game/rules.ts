// プレイヤーの持ち物と、できる操作。端末内でもサーバーでも同じ決まりを使う。
import { ACTION_IDS, MAX_ACTIONS, type Action, type Defense, type Result, type Tools } from './battle';
import { CONTROL_IDS, HOST_IDS, MAX_LEVEL, REAL_HOSTS, TOOL_IDS, type ControlId, type RealHost, type ToolId } from './content';
import { makeName } from './league';
import { MAX_OPTIONS } from './puzzle';
import { RANKED_BUDGET, START_RATING, layoutPoints, ratingChange, seasonOf, stepOf } from './ranked';
import { unlockLevel, levelOf } from './progress';
import type { Grade } from './incident';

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
  /** ランク戦: 今シーズンのレートと、専用の守り */
  season: string;
  rating: number;
  rankedPlayed: number;
  layout: Defense;
  stats: Stats;
  daily: Daily;
  tutorialDone: boolean;
  xp: number;
}

export type Mode = 'casual' | 'ranked';
export interface Stats { raids: number; wins: number; stars: number; perfect: number; defended: number; breached: number; incidentS: number }
export interface Daily { day: string; progress: Record<MissionId, number>; claimed: MissionId[]; incidents: number }

export const MISSIONS = {
  raid: { name: '侵入を2回成功させる', goal: 2, reward: 150 },
  quiet: { name: '追跡度50%未満で成功する', goal: 1, reward: 200 },
  ranked: { name: 'ランク戦を2回戦う', goal: 2, reward: 150 },
} as const;
export type MissionId = keyof typeof MISSIONS;
export const MISSION_IDS = Object.keys(MISSIONS) as MissionId[];
export const TUTORIAL_REWARD = 300;
const DEFEND_REWARD = 40;

const dayOf = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
const freshDaily = (day: string): Daily => ({ day, progress: { raid: 0, quiet: 0, ranked: 0 }, claimed: [], incidents: 0 });
export const INCIDENT_REWARDS: Record<Grade, { coins: number; xp: number }> = { S: { coins: 200, xp: 120 }, A: { coins: 150, xp: 90 }, B: { coins: 80, xp: 60 }, C: { coins: 30, xp: 40 } };
export const INCIDENT_PER_DAY = 3;
const TUTORIAL_XP = 100;

export type Command =
  | { type: 'harden'; host: RealHost; stat: 'patch' | 'password' }
  | { type: 'control'; control: ControlId }
  | { type: 'tool'; tool: ToolId }
  | { type: 'collect' }
  | { type: 'rename' }
  | { type: 'layout'; key: string; delta: 1 | -1 }
  | { type: 'claim'; mission: MissionId }
  | { type: 'tutorial' }
  | { type: 'incident'; grade: Grade };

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
    season: seasonOf(now), rating: START_RATING, rankedPlayed: 0, layout: startLayout(),
    stats: { raids: 0, wins: 0, stars: 0, perfect: 0, defended: 0, breached: 0, incidentS: 0 }, daily: freshDaily(dayOf(now)), tutorialDone: false, xp: 0,
  };
}

function startLayout(): Defense {
  const d = emptyDefense();
  // ゼロデイが無ければ、どの業種でもデータベースまで届かない配置(18ポイント)
  Object.assign(d.patch, { web: 2, mail: 2, vpn: 2, db: 2 });
  Object.assign(d.password, { web: 2, file: 2, admin: 2 });
  Object.assign(d.controls, { edr: 2, waf: 2 });
  return d;
}

/** 古い保存データに項目を足し、日付やシーズンが変わっていれば区切る */
export function refresh(saved: Player, now: number): Player {
  const fresh = newPlayer(saved.id, saved.name, now);
  const p: Player = { ...fresh, ...saved, stats: { ...fresh.stats, ...saved.stats }, daily: { ...fresh.daily, ...saved.daily }, layout: structuredClone(saved.layout ?? fresh.layout) };
  // レベル導入前から遊んでいる人は、戦った回数の分だけ経験値を持って始める
  if (saved.xp === undefined) p.xp = (saved.stats?.raids ?? 0) * 60 + (saved.tutorialDone ? TUTORIAL_XP : 0);
  for (const key of LAYOUT_KEYS) {
    const [group, name] = key.split(':') as ['patch' | 'password' | 'controls', string];
    const values = p.layout[group] as Record<string, number>;
    if (stepOf(key) === 2) values[name] = values[name] >= 2 ? 2 : 0;
  }
  if (p.daily.day !== dayOf(now)) p.daily = freshDaily(dayOf(now));
  if (p.season !== seasonOf(now)) {
    p.season = seasonOf(now);
    p.rating = Math.round((p.rating + START_RATING) / 2);
    p.rankedPlayed = 0;
  }
  return p;
}

/** ランク用の守りの鍵: "patch:web" "controls:ids" の形 */
export const LAYOUT_KEYS = [...REAL_HOSTS.flatMap((h) => [`patch:${h}`, `password:${h}`]), ...CONTROL_IDS.map((c) => `controls:${c}`)];

export function apply(player: Player, command: Command, now: number): { player: Player; error: string } {
  const p: Player = structuredClone(refresh(player, now));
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
      if (p.tools[command.tool] >= 2 && levelOf(p.xp) < unlockLevel('tool3')) return no(`Lv3の道具はレベル${unlockLevel('tool3')}で解放されます。`);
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
    case 'layout': {
      const [group, key] = command.key.split(':') as ['patch' | 'password' | 'controls', string];
      const values = p.layout[group] as Record<string, number>;
      const next = values[key] + command.delta * stepOf(command.key);
      if (next < 0 || next > MAX_LEVEL) return no('これ以上は変えられません。');
      values[key] = next;
      if (layoutPoints(p.layout) > RANKED_BUDGET) return no('ポイントが足りません。ほかを下げてから上げてください。');
      break;
    }
    case 'claim': {
      const mission = MISSIONS[command.mission];
      if (p.daily.claimed.includes(command.mission)) return no('受取済みです。');
      if (p.daily.progress[command.mission] < mission.goal) return no('まだ達成していません。');
      p.daily.claimed.push(command.mission);
      p.coins += mission.reward;
      break;
    }
    case 'tutorial':
      if (p.tutorialDone) return no('受取済みです。');
      p.tutorialDone = true;
      p.coins += TUTORIAL_REWARD;
      p.xp += TUTORIAL_XP;
      break;
    case 'incident':
      if (p.daily.incidents >= INCIDENT_PER_DAY) return no(`報酬は1日${INCIDENT_PER_DAY}回までです。練習は何度でもできます。`);
      p.daily.incidents++;
      p.coins += INCIDENT_REWARDS[command.grade].coins;
      p.xp += INCIDENT_REWARDS[command.grade].xp;
      if (command.grade === 'S') p.stats.incidentS++;
      break;
    default: return no('その操作はできません。');
  }
  return error ? no(error) : { player: p, error: '' };
}

/** 狙える相手 */
export interface Target { id: string; name: string; trophies: number; rating: number; defense: Defense; loot: number; cpu: boolean; mode: Mode }

/** 盗まれるのは持ちコインの2割まで。初心者からも少しは取れるようにする */
export const lootOf = (p: Player): number => Math.min(2000, Math.floor(p.coins * 0.2) + 150 + points(p.defense) * 15);

export const targetOf = (p: Player, mode: Mode = 'casual', cpu = false): Target => ({
  id: p.id, name: p.name, trophies: p.trophies, rating: p.rating, cpu, mode,
  defense: mode === 'ranked' ? p.layout : p.defense, loot: mode === 'ranked' ? 0 : lootOf(p),
});

/** trophies は通常戦の評価、rating はランク戦のレートの増減(攻撃側から見た値) */
export interface Outcome { result: Result; mode: Mode; coins: number; trophies: number; rating: number }

export function outcomeOf(result: Result, mode: Mode, target: { loot: number; trophies: number; rating: number }, attacker: Player): Outcome {
  if (mode === 'ranked') return { result, mode, coins: 0, trophies: 0, rating: ratingChange(result.stars, attacker.rating, target.rating) };
  const gap = Math.max(-8, Math.min(8, Math.round((target.trophies - attacker.trophies) / 30)));
  const trophies = result.stars ? Math.max(3, result.stars * 10 + gap) : Math.min(-3, -12 + gap);
  return { result, mode, coins: Math.round(target.loot * result.looted), trophies, rating: 0 };
}

const floor = (n: number) => Math.max(0, n);

export function settleAttacker(p: Player, o: Outcome, now: number): Player {
  const n = structuredClone(refresh(p, now));
  const { stars, trace } = o.result;
  n.coins += o.coins;
  n.trophies = floor(n.trophies + o.trophies);
  n.stats.raids++;
  n.stats.stars += stars;
  n.xp += 40 + stars * 20;
  if (stars) n.stats.wins++;
  if (stars === 3) n.stats.perfect++;
  if (stars) n.daily.progress.raid++;
  if (stars && trace < 50) n.daily.progress.quiet++;
  if (o.mode === 'ranked') {
    n.rating = floor(n.rating + o.rating);
    n.rankedPlayed++;
    n.daily.progress.ranked++;
  } else n.shieldUntil = 0;
  return n;
}

export function settleDefender(p: Player, o: Outcome, now: number): Player {
  const n = structuredClone(refresh(p, now));
  const { stars } = o.result;
  if (stars) n.stats.breached++;
  else n.stats.defended++;
  if (o.mode === 'ranked') {
    n.rating = floor(n.rating - o.rating);
    return n;
  }
  n.coins = floor(n.coins - Math.min(o.coins, Math.floor(n.coins * 0.2))) + (stars ? 0 : DEFEND_REWARD);
  n.trophies = floor(n.trophies - o.trophies);
  if (stars) n.shieldUntil = now + SHIELD_HOURS * HOUR;
  return n;
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const oneOf = (list: readonly string[], v: unknown) => typeof v === 'string' && list.includes(v);

/** 通信で届いた操作の列を、形を確かめてから使う */
export const isActions = (value: unknown): value is Action[] =>
  Array.isArray(value) && value.length <= MAX_ACTIONS && value.every((a) => object(a) && oneOf(ACTION_IDS, a.type) && oneOf(HOST_IDS, a.host)
    && (a.choice === undefined || (Number.isInteger(a.choice) && (a.choice as number) >= 0 && (a.choice as number) < MAX_OPTIONS)));

export function isCommand(value: unknown): value is Command {
  if (!object(value)) return false;
  switch (value.type) {
    case 'harden': return oneOf(REAL_HOSTS, value.host) && (value.stat === 'patch' || value.stat === 'password');
    case 'control': return oneOf(CONTROL_IDS, value.control);
    case 'tool': return oneOf(TOOL_IDS, value.tool);
    case 'layout': return oneOf(LAYOUT_KEYS, value.key) && (value.delta === 1 || value.delta === -1);
    case 'claim': return oneOf(MISSION_IDS, value.mission);
    case 'incident': return oneOf(['S', 'A', 'B', 'C'], value.grade);
    case 'collect':
    case 'rename':
    case 'tutorial': return true;
    default: return false;
  }
}
