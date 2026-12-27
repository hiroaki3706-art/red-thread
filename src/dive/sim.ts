// 泡の動きと掘削、強化。画面に依存しない。
import { GOAL_ID } from './treasures';
import { exposed, layerAt, newWorld, HEIGHT, LAYERS, RECOVER_AT, SURFACE, WIDTH, type Relic, type World } from './world';

export type Kind = 'bubble' | 'bomb' | 'drill';
export interface Ball { x: number; y: number; vx: number; vy: number; kind: Kind; hits: number }
export type Upgrade = 'balls' | 'power' | 'speed' | 'size' | 'bomb' | 'drill';

export const UPGRADES: Record<Upgrade, { name: string; text: string; base: number; growth: number; max: number }> = {
  balls: { name: '泡を増やす', text: '泡 +2', base: 48, growth: 1.3, max: 30 },
  power: { name: '泡の威力', text: '固い層に強くなる', base: 240, growth: 2.1, max: 8 },
  speed: { name: '泡の速さ', text: 'よく跳ねる', base: 128, growth: 1.9, max: 6 },
  size: { name: '削る幅', text: '一度に広く削る', base: 800, growth: 3.5, max: 3 },
  bomb: { name: '爆ぜ泡', text: 'ときどき大爆発する泡', base: 480, growth: 2.4, max: 6 },
  drill: { name: '錐の泡', text: '跳ね返らずに突き抜ける泡', base: 1440, growth: 2.6, max: 4 },
};

export interface Game {
  world: World;
  balls: Ball[];
  money: number;
  levels: Record<Upgrade, number>;
  /** 遺物でもらった収入の倍率 */
  bonus: number;
  time: number;
  cleared: boolean;
  /** 指で呼んでいる場所 */
  pull: { x: number; y: number } | null;
}

export type Event = { type: 'blast'; x: number; y: number } | { type: 'found'; relic: Relic };

export const START_BALLS = 4;
const BOMB_EVERY = 14;
const BOMB_RADIUS = 7;
const GRAVITY = 130;

export function newGame(): Game {
  const game: Game = {
    world: newWorld(), balls: [], money: 0, bonus: 1, time: 0, cleared: false, pull: null,
    levels: { balls: 0, power: 0, speed: 0, size: 0, bomb: 0, drill: 0 },
  };
  for (let i = 0; i < START_BALLS; i++) addBall(game, 'bubble');
  return game;
}

export function addBall(game: Game, kind: Kind): void {
  const angle = Math.PI * (0.2 + 0.6 * Math.random());
  game.balls.push({ x: WIDTH * (0.3 + 0.4 * Math.random()), y: SURFACE - 4, vx: Math.cos(angle), vy: Math.sin(angle), kind, hits: 0 });
}

export const price = (game: Game, id: Upgrade): number => Math.round(UPGRADES[id].base * Math.pow(UPGRADES[id].growth, game.levels[id]));

export function buy(game: Game, id: Upgrade): boolean {
  if (game.levels[id] >= UPGRADES[id].max || game.money < price(game, id)) return false;
  game.money -= price(game, id);
  grant(game, id);
  return true;
}

/** 代金なしの強化。遺物の報酬にも使う */
export function grant(game: Game, id: Upgrade): void {
  game.levels[id]++;
  if (id === 'balls') { addBall(game, 'bubble'); addBall(game, 'bubble'); }
  if (id === 'bomb' || id === 'drill') addBall(game, id);
}

function carve(game: Game, cx: number, cy: number, radius: number, power: number): void {
  const { world } = game;
  for (let y = Math.max(SURFACE, cy - radius); y <= Math.min(HEIGHT - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(WIDTH - 1, cx + radius); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius + 0.5) continue;
      const i = y * WIDTH + x;
      if (world.hp[i] <= 0 || world.relic[i]) continue;
      world.hp[i] -= power;
      world.dirty.add(i);
      if (world.hp[i] <= 0) game.money += LAYERS[layerAt(x, y)].value * game.bonus;
    }
  }
}

const solid = (world: World, x: number, y: number): boolean => {
  const i = Math.floor(y) * WIDTH + Math.floor(x);
  return world.hp[i] > 0 || (world.relic[i] > 0 && !world.relics[world.relic[i] - 1].found);
};

function moveBall(game: Game, ball: Ball, step: number, events: Event[]): void {
  let nx = ball.x + ball.vx * step;
  let ny = ball.y + ball.vy * step;
  if (nx < 0 || nx >= WIDTH) { ball.vx = -ball.vx; nx = ball.x; }
  if (ny < 0 || ny >= HEIGHT) { ball.vy = -ball.vy; ny = ball.y; }
  if (!solid(game.world, nx, ny)) { ball.x = nx; ball.y = ny; return; }

  const cx = Math.floor(nx);
  const cy = Math.floor(ny);
  const power = 1 + game.levels.power;
  carve(game, cx, cy, 2 + game.levels.size, power);
  ball.hits++;
  if (ball.kind === 'bomb' && ball.hits % BOMB_EVERY === 0) {
    carve(game, cx, cy, BOMB_RADIUS + game.levels.size, power * 2);
    events.push({ type: 'blast', x: cx, y: cy });
  }
  // 錐の泡は、壊せたならそのまま進む
  if (ball.kind === 'drill' && !solid(game.world, nx, ny)) { ball.x = nx; ball.y = ny; return; }

  const hitX = solid(game.world, nx, ball.y);
  const hitY = solid(game.world, ball.x, ny);
  if (hitX || !hitY) ball.vx = -ball.vx;
  if (hitY || !hitX) ball.vy = -ball.vy;
  // 同じ場所を往復しないように、少しだけ向きを散らす
  const turn = (Math.random() - 0.5) * 0.5;
  const { vx, vy } = ball;
  ball.vx = vx * Math.cos(turn) - vy * Math.sin(turn);
  ball.vy = vx * Math.sin(turn) + vy * Math.cos(turn);
}

export function update(game: Game, dt: number): Event[] {
  const events: Event[] = [];
  if (game.cleared) return events;
  game.time += dt;
  const speed = 70 + game.levels.speed * 14;
  const steps = Math.ceil(speed * dt);
  const step = (speed * dt) / steps;
  for (const ball of game.balls) {
    // 重力で下へ寄せる。指で呼んでいる間は、そちらへ曲がる
    let ax = 0;
    let ay = GRAVITY / speed;
    if (game.pull) {
      const dx = game.pull.x - ball.x;
      const dy = game.pull.y - ball.y;
      const distance = Math.hypot(dx, dy) || 1;
      ax += (dx / distance) * 3;
      ay += (dy / distance) * 3;
    }
    ball.vx += ax * dt;
    ball.vy += ay * dt;
    const length = Math.hypot(ball.vx, ball.vy) || 1;
    ball.vx /= length;
    ball.vy /= length;
    for (let i = 0; i < steps; i++) moveBall(game, ball, step, events);
  }
  for (const relic of game.world.relics) {
    if (relic.found || exposed(game.world, relic) < RECOVER_AT) continue;
    relic.found = true;
    relic.cells.forEach((i) => { game.world.hp[i] = 0; game.world.dirty.add(i); });
    game.money += relic.cells.length * 2 * game.bonus;
    if (relic.treasure.id === GOAL_ID) game.cleared = true;
    events.push({ type: 'found', relic });
  }
  return events;
}
