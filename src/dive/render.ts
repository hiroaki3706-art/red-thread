// 地形はドットの画像として持ち、変わったマスだけ塗り直す。泡と光はその上に重ねる。
import type { Game, Kind } from './sim';
import { HEIGHT, SURFACE, WIDTH, layerAt, LAYERS, type World } from './world';

type Rgb = [number, number, number];
const EARTH: Rgb[] = [[132, 104, 74], [150, 126, 84], [128, 82, 80], [84, 80, 112]];
const BALL: Record<Kind, string> = { bubble: '#dff8ff', bomb: '#ff9b42', drill: '#c58bff' };
const noise = (i: number) => ((Math.imul(i, 2654435761) >>> 24) / 255 - 0.5) * 22;

export interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }

function colorOf(world: World, i: number): Rgb {
  const x = i % WIDTH;
  const y = Math.floor(i / WIDTH);
  const open = [i - 1, i + 1, i - WIDTH, i + WIDTH].some((n) => world.hp[n] === 0 && !world.relic[n]);
  const relic = world.relic[i] ? world.relics[world.relic[i] - 1] : null;
  // 遺物は、隣が削れた所から姿を現す
  if (relic && !relic.found && open) return relic.treasure.color;
  if (world.hp[i] <= 0 && !(relic && !relic.found)) {
    const depth = y / HEIGHT;
    return [Math.round(12 - depth * 9), Math.round(52 - depth * 40), Math.round(84 - depth * 56)];
  }
  const layer = layerAt(x, y);
  const damage = relic ? 1 : 0.6 + 0.4 * (world.hp[i] / LAYERS[layer].hp);
  const n = noise(i + x);
  const edge = open ? 34 : 0;
  return EARTH[layer].map((c) => Math.max(0, Math.min(255, Math.round((c + n) * damage + edge)))) as Rgb;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const SCALE = 4;
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext('2d')!;
  const terrain = document.createElement('canvas');
  terrain.width = WIDTH;
  terrain.height = HEIGHT;
  const tctx = terrain.getContext('2d')!;
  const image = tctx.createImageData(WIDTH, HEIGHT);
  let painted = false;

  const paint = (world: World, i: number) => {
    const [r, g, b] = colorOf(world, i);
    image.data.set([r, g, b, 255], i * 4);
  };

  return function draw(game: Game, sparks: Spark[]): void {
    const { world } = game;
    if (!painted) {
      for (let i = 0; i < WIDTH * HEIGHT; i++) paint(world, i);
      painted = true;
    } else {
      // 削れたマスの周りは、縁の明るさや遺物の見え方も変わる
      for (const i of world.dirty) {
        for (const n of [i, i - 1, i + 1, i - WIDTH, i + WIDTH]) if (n >= 0 && n < WIDTH * HEIGHT) paint(world, n);
      }
    }
    const changed = world.dirty.size > 0;
    world.dirty.clear();
    if (changed || game.time < 0.1) tctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(terrain, 0, 0, canvas.width, canvas.height);

    // 水面と船
    ctx.fillStyle = '#7fd8ff55';
    ctx.fillRect(0, (SURFACE - 8) * SCALE, canvas.width, 2);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(canvas.width / 2 - 36, 8, 72, 14);
    ctx.fillRect(canvas.width / 2 - 8, 0, 16, 10);

    for (const ball of game.balls) {
      ctx.fillStyle = BALL[ball.kind];
      ctx.shadowColor = BALL[ball.kind];
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(ball.x * SCALE, ball.y * SCALE, ball.kind === 'bubble' ? 5 : 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x * SCALE, s.y * SCALE, 6, 6);
    }
    ctx.globalAlpha = 1;
    if (game.pull) {
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(game.pull.x * SCALE, game.pull.y * SCALE, 24 + Math.sin(game.time * 8) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
}
