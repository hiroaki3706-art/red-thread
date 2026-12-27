// 攻撃の計算。乱数を使わないので、同じ守りと同じ操作なら必ず同じ結果になる
// （リプレイと、サーバーでの結果の確認に使う）。画面には依存しない。
import { ABILITIES, BUILDINGS, DEFENSES, GRID, UNITS, UNIT_IDS, type AbilityId, type BuildingId, type UnitId } from './content';

export const TICKS_PER_SECOND = 10;
export const MAX_TICKS = 75 * TICKS_PER_SECOND;
const DT = 1 / TICKS_PER_SECOND;
const ABILITY_RADIUS = 1.6;
const BACKDOOR_DAMAGE = 320;
const ZERODAY_TICKS = 6 * TICKS_PER_SECOND;

export interface Building { id: number; type: BuildingId; level: number; x: number; y: number }
export type Army = Record<UnitId, number>;
export type UnitLevels = Record<UnitId, number>;

export type Action =
  | { t: number; unit: UnitId; x: number; y: number }
  | { t: number; ability: AbilityId; x: number; y: number };

export interface Structure extends Building { hp: number; max: number; offUntil: number }
export interface Unit { id: number; type: UnitId; level: number; x: number; y: number; hp: number; max: number; target: number; path: number[]; seen: number; revealedUntil: number; copy: boolean }
export interface Effect { kind: 'shot' | 'hit' | 'boom' | 'trap' | 'zeroday' | 'backdoor' | 'spawn'; x: number; y: number; tx?: number; ty?: number }

export interface Battle {
  tick: number;
  structures: Structure[];
  units: Unit[];
  levels: UnitLevels;
  army: Army;
  abilities: Record<AbilityId, number>;
  /** 壊れた回数。道を探し直す目印 */
  version: number;
  nextId: number;
  /** この1コマで起きたこと（描画用） */
  effects: Effect[];
}

/** 外周の1マスは「インターネット」。そこからしか送り込めない */
export const isEdge = (x: number, y: number): boolean => x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1;
export const inGrid = (x: number, y: number): boolean => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < GRID && y < GRID;
const level = <T,>(values: T[], n: number): T => values[Math.min(values.length, Math.max(1, n)) - 1];

export function createBattle(base: Building[], levels: UnitLevels, army: Army): Battle {
  return {
    tick: 0,
    structures: base.map((b) => {
      const hp = level(BUILDINGS[b.type].hp, b.level);
      return { ...b, hp, max: hp, offUntil: 0 };
    }),
    units: [], levels: { ...levels }, army: { ...army }, abilities: { zeroday: 1, backdoor: 1 }, version: 0, nextId: 1, effects: [],
  };
}

function spawn(b: Battle, type: UnitId, x: number, y: number, copy = false): void {
  const lv = b.levels[type];
  const hp = level(UNITS[type].hp, lv);
  b.units.push({ id: b.nextId++, type, level: lv, x, y, hp, max: hp, target: -1, path: [], seen: -1, revealedUntil: 0, copy });
  b.effects.push({ kind: 'spawn', x, y });
}

const near = (ax: number, ay: number, bx: number, by: number, range: number) => (ax - bx) ** 2 + (ay - by) ** 2 <= range * range;

/** 操作を適用する。できないときは理由を返す */
export function act(b: Battle, action: Action): string {
  if (!inGrid(action.x, action.y)) return '盤の外です。';
  if ('unit' in action) {
    if (!UNIT_IDS.includes(action.unit)) return 'その攻撃手段はありません。';
    if (!isEdge(action.x, action.y)) return '送り込めるのは、外周（インターネット側）のマスだけです。';
    if (b.army[action.unit] <= 0) return 'もう残っていません。';
    b.army[action.unit]--;
    spawn(b, action.unit, action.x, action.y);
    return '';
  }
  if (!(action.ability in ABILITIES) || b.abilities[action.ability] <= 0) return 'もう使いました。';
  b.abilities[action.ability]--;
  b.effects.push({ kind: action.ability, x: action.x, y: action.y });
  b.structures.forEach((s) => {
    if (s.hp <= 0 || s.type === 'sandbox' || !near(s.x, s.y, action.x, action.y, ABILITY_RADIUS)) return;
    if (action.ability === 'zeroday') s.offUntil = b.tick + ZERODAY_TICKS;
    else damage(b, s, BACKDOOR_DAMAGE);
  });
  return '';
}

function damage(b: Battle, s: Structure, amount: number): boolean {
  if (s.hp <= 0) return false;
  s.hp = Math.max(0, s.hp - amount);
  if (s.hp > 0) return false;
  b.version++;
  b.effects.push({ kind: 'boom', x: s.x, y: s.y });
  return true;
}

const standing = (b: Battle) => b.structures.filter((s) => s.hp > 0 && s.type !== 'sandbox');
const wallAt = (b: Battle, x: number, y: number) => b.structures.find((s) => s.hp > 0 && s.type === 'firewall' && s.x === x && s.y === y);

/** 狙いの好みに合う設備。なければ何でも */
function candidates(b: Battle, type: UnitId): Structure[] {
  const all = standing(b).filter((s) => s.type !== 'firewall');
  const want = UNITS[type].target;
  const match = all.filter((s) => (want === 'defense' ? DEFENSES.includes(s.type)
    : want === 'vault' ? s.type === 'vault' || s.type === 'honeypot'
      : want === 'core' ? s.type === 'core' : true));
  return match.length ? match : all;
}

/** 壁は「壊すのにかかる時間」を足した距離として、いちばん早い道を選ぶ */
function findPath(b: Battle, u: Unit): void {
  const spec = UNITS[u.type];
  const targets = candidates(b, u.type);
  const start = Math.round(u.y) * GRID + Math.round(u.x);
  const cost = new Array<number>(GRID * GRID).fill(Infinity);
  const from = new Array<number>(GRID * GRID).fill(-1);
  const done = new Array<boolean>(GRID * GRID).fill(false);
  const solid = new Map(standing(b).map((s) => [s.y * GRID + s.x, s]));
  cost[start] = 0;
  u.target = -1;
  u.path = [];
  u.seen = b.version;
  for (;;) {
    let cell = -1;
    for (let i = 0; i < cost.length; i++) if (!done[i] && cost[i] < Infinity && (cell < 0 || cost[i] < cost[cell])) cell = i;
    if (cell < 0) return;
    done[cell] = true;
    const x = cell % GRID;
    const y = (cell - x) / GRID;
    const goal = targets.find((s) => near(x, y, s.x, s.y, Math.max(1, spec.range)));
    if (goal) {
      u.target = goal.id;
      for (let i = cell; i !== start && i >= 0; i = from[i]) u.path.unshift(i);
      return;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inGrid(nx, ny)) continue;
      const next = ny * GRID + nx;
      const block = solid.get(next);
      if (block && block.type !== 'firewall') continue;
      const extra = block ? (block.hp / (level(spec.dps, u.level) * (u.type === 'ransom' ? 3 : 1))) * spec.speed : 0;
      const total = cost[cell] + 1 + extra;
      if (total < cost[next]) {
        cost[next] = total;
        from[next] = cell;
      }
    }
  }
}

function moveUnit(b: Battle, u: Unit): void {
  const spec = UNITS[u.type];
  const dps = level(spec.dps, u.level);
  if (u.seen !== b.version || !b.structures.some((s) => s.id === u.target && s.hp > 0)) findPath(b, u);
  const target = b.structures.find((s) => s.id === u.target);
  if (!target || target.hp <= 0) return;

  if (near(u.x, u.y, target.x, target.y, Math.max(1.05, spec.range))) {
    u.revealedUntil = b.tick + TICKS_PER_SECOND;
    // 離れて撃つボットは、当てている間その防御を止める
    if (u.type === 'ddos' && DEFENSES.includes(target.type)) target.offUntil = Math.max(target.offUntil, b.tick + 3);
    if (b.tick % 3 === 0) b.effects.push({ kind: 'hit', x: u.x, y: u.y, tx: target.x, ty: target.y });
    // ワームは設備を壊すと1体増える（増えた分は増えない）
    if (damage(b, target, dps * DT) && u.type === 'worm' && !u.copy) spawn(b, 'worm', u.x, u.y, true);
    return;
  }
  const next = u.path[0];
  if (next === undefined) return;
  const nx = next % GRID;
  const ny = (next - nx) / GRID;
  const wall = wallAt(b, nx, ny);
  if (wall && near(u.x, u.y, nx, ny, 1.05)) {
    u.revealedUntil = b.tick + TICKS_PER_SECOND;
    if (b.tick % 3 === 0) b.effects.push({ kind: 'hit', x: u.x, y: u.y, tx: nx, ty: ny });
    damage(b, wall, dps * (u.type === 'ransom' ? 3 : 1) * DT);
    return;
  }
  const dx = nx - u.x;
  const dy = ny - u.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const stride = spec.speed * DT;
  if (dist <= stride) {
    u.x = nx;
    u.y = ny;
    u.path.shift();
  } else {
    u.x += (dx / dist) * stride;
    u.y += (dy / dist) * stride;
  }
}

/** 侵入検知の範囲にいるか、攻撃中でなければ、スパイウェアは見えない */
export function visible(b: Battle, u: Unit): boolean {
  if (u.type !== 'spyware' || u.revealedUntil > b.tick) return true;
  return b.structures.some((s) => s.type === 'ids' && s.hp > 0 && s.offUntil <= b.tick && near(s.x, s.y, u.x, u.y, BUILDINGS.ids.range ?? 0));
}

function defend(b: Battle, s: Structure): void {
  const spec = BUILDINGS[s.type];
  if (s.hp <= 0 || s.offUntil > b.tick || !spec.dps || !spec.range) return;
  const inRange = b.units.filter((u) => u.hp > 0 && near(s.x, s.y, u.x, u.y, spec.range as number) && visible(b, u));
  if (!inRange.length) return;
  if (s.type === 'sandbox') {
    inRange.forEach((u) => { u.hp -= level(spec.dps as number[], s.level); });
    s.hp = 0;
    b.effects.push({ kind: 'trap', x: s.x, y: s.y });
    return;
  }
  const dps = level(spec.dps, s.level);
  const hits = s.type === 'edr' ? inRange : [inRange.reduce((a, u) => ((u.x - s.x) ** 2 + (u.y - s.y) ** 2 < (a.x - s.x) ** 2 + (a.y - s.y) ** 2 ? u : a))];
  hits.forEach((u) => {
    u.hp -= dps * DT;
    if (b.tick % 3 === 0) b.effects.push({ kind: 'shot', x: s.x, y: s.y, tx: u.x, ty: u.y });
  });
}

/** 0.1秒進める */
export function tick(b: Battle): void {
  b.units.forEach((u) => moveUnit(b, u));
  b.structures.forEach((s) => defend(b, s));
  b.units.filter((u) => u.hp <= 0).forEach((u) => b.effects.push({ kind: 'boom', x: u.x, y: u.y }));
  b.units = b.units.filter((u) => u.hp > 0);
  b.tick++;
}

const counted = (s: Structure) => s.type !== 'firewall' && s.type !== 'sandbox';

export interface Result {
  /** 壊した割合（0〜100） */
  percent: number;
  stars: number;
  /** 盗めた割合（0〜1）。データ庫と管理サーバーに与えた傷で決まる */
  looted: number;
}

export function resultOf(b: Battle): Result {
  const all = b.structures.filter(counted);
  const percent = all.length ? Math.floor((all.filter((s) => s.hp <= 0).length / all.length) * 100) : 0;
  const core = b.structures.some((s) => s.type === 'core' && s.hp <= 0);
  const stores = b.structures.filter((s) => s.type === 'vault' || s.type === 'core');
  const max = stores.reduce((sum, s) => sum + s.max, 0);
  return {
    percent,
    stars: (percent >= 50 ? 1 : 0) + (core ? 1 : 0) + (percent === 100 ? 1 : 0),
    looted: max ? stores.reduce((sum, s) => sum + (s.max - s.hp), 0) / max : 0,
  };
}

/** 送り込む物も残りもなくなったか、全部壊したら終わり */
export function isOver(b: Battle): boolean {
  if (b.tick >= MAX_TICKS || resultOf(b).percent === 100) return true;
  return !b.units.length && UNIT_IDS.every((id) => b.army[id] <= 0);
}

/** 記録された操作を最初から再生して、結果を出す */
export function simulate(base: Building[], levels: UnitLevels, army: Army, actions: Action[]): Battle {
  const b = createBattle(base, levels, army);
  const last = actions.reduce((n, a) => Math.max(n, a.t), 0);
  let next = 0;
  while (!isOver(b)) {
    while (next < actions.length && actions[next].t <= b.tick) act(b, actions[next++]);
    // 途中でやめた場合は、残った攻撃が片付いた時点で終わり
    if (!b.units.length && b.tick >= last) break;
    b.effects = [];
    tick(b);
  }
  return b;
}
