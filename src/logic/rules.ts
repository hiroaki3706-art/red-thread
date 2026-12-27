// 画面にも保存にも依存しないルール。テストはここを対象にする。
import type { Hazard, NightEvent, Rank } from '../types';

export const COMBO_WINDOW_SEC = 3;
export const OVERDRIVE_EVERY = 8;
export const THROW_MIN_SPEED = 650;
export const THROW_MAX_SPEED = 2600;
export const FLIGHT_STOP_SPEED = 160;
const FLIGHT_FRICTION_PER_SEC = 0.3;
const WALL_BOUNCE = 0.7;
const COMBO_BONUS_STEP = 0.1;
const COMBO_BONUS_CAP = 20;

export function comboScore(base: number, combo: number): number {
  return Math.round(base * (1 + Math.min(Math.max(combo - 1, 0), COMBO_BONUS_CAP) * COMBO_BONUS_STEP));
}

/** コンボが OVERDRIVE の節目をまたいだか */
export function crossedOverdrive(before: number, after: number): boolean {
  return Math.floor(after / OVERDRIVE_EVERY) > Math.floor(before / OVERDRIVE_EVERY);
}

export function nightRank(ramRatio: number, mistakes: number): Rank {
  if (ramRatio >= 0.7 && mistakes === 0) return 'S';
  if (ramRatio >= 0.5 && mistakes <= 1) return 'A';
  return ramRatio >= 0.25 ? 'B' : 'C';
}

/** 監視の目を一度も消さず、実際に出会っていれば前任者を救える */
export function canRescue(watcherSeen: number, watcherKills: number): boolean {
  return watcherSeen > 0 && watcherKills === 0;
}

const HAZARD_CYCLE_SEC = 9;
const HAZARD_ACTIVE_SEC = 5;
export const HAZARD_WARNING_SEC = 2;

/**
 * 経過時間から妨害の状態を決める。周期の前半は平常、後半が妨害で、種類は交互。
 * active は発動中のもの、next は予告中のもの
 */
export function hazardAt(elapsed: number): { active: Hazard | null; next: Hazard | null } {
  const cycle = Math.floor(elapsed / HAZARD_CYCLE_SEC);
  const phase = elapsed - cycle * HAZARD_CYCLE_SEC;
  const kind: Hazard = cycle % 2 === 0 ? 'jam' : 'mirror';
  const start = HAZARD_CYCLE_SEC - HAZARD_ACTIVE_SEC;
  if (phase >= start) return { active: kind, next: null };
  return { active: null, next: phase >= start - HAZARD_WARNING_SEC ? kind : null };
}

export interface Sample {
  x: number;
  y: number;
  t: number;
}

/** 指を離す直前の動きから投げる速度(px/s)を求める。遅ければ null */
export function throwVelocity(samples: readonly Sample[], now: number): { vx: number; vy: number } | null {
  const recent = samples.filter((s) => now - s.t <= 100);
  if (recent.length < 2) return null;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = (last.t - first.t) / 1000;
  if (dt <= 0) return null;
  const vx = (last.x - first.x) / dt;
  const vy = (last.y - first.y) / dt;
  const speed = Math.hypot(vx, vy);
  if (speed < THROW_MIN_SPEED) return null;
  const scale = Math.min(1, THROW_MAX_SPEED / speed);
  return { vx: vx * scale, vy: vy * scale };
}

export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
}

/** 飛行中のウィンドウを1コマ進める。まだ飛んでいれば true */
export function stepFlight(body: Body, dt: number, width: number, height: number): boolean {
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  const maxX = Math.max(0, width - body.w);
  const maxY = Math.max(0, height - body.h);
  if (body.x < 0 || body.x > maxX) {
    body.x = Math.min(maxX, Math.max(0, body.x));
    body.vx *= -WALL_BOUNCE;
  }
  if (body.y < 0 || body.y > maxY) {
    body.y = Math.min(maxY, Math.max(0, body.y));
    body.vy *= -WALL_BOUNCE;
  }
  const friction = Math.pow(FLIGHT_FRICTION_PER_SEC, dt);
  body.vx *= friction;
  body.vy *= friction;
  return Math.hypot(body.vx, body.vy) > FLIGHT_STOP_SPEED;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export const BLAST_RADIUS = 360;

export function withinBlast(center: Rect, target: Rect): boolean {
  const dx = center.x + center.w / 2 - (target.x + target.w / 2);
  const dy = center.y + center.h / 2 - (target.y + target.h / 2);
  return Math.hypot(dx, dy) <= BLAST_RADIUS;
}

/** エンドレスは一定間隔で事件が巡ってくる */
export const ENDLESS_EVENT_SEC = 16;
export const endlessEvent = (index: number): NightEvent =>
  (['storm', 'bombs', 'update', 'blackout'] as const)[index % 4];

/** mulberry32。同じシードなら同じ並びになる */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateSeed(key: string): number {
  return Number(key.replaceAll('-', ''));
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
