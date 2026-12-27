// 海底の地形。画面に依存しない。
import { TREASURES, type Treasure } from './treasures';

export const WIDTH = 180;
export const HEIGHT = 276;
export const SURFACE = 14;

/** 深いほど固く、高く売れる */
export const LAYERS = [
  { until: 70, hp: 3, value: 1 },
  { until: 130, hp: 9, value: 2 },
  { until: 200, hp: 24, value: 4 },
  { until: HEIGHT, hp: 52, value: 7 },
];
/** 層の境目は波打たせる */
export const layerAt = (x: number, y: number): number => {
  const wave = Math.round(Math.sin(x / 13) * 4 + Math.sin(x / 5.3) * 2);
  const found = LAYERS.findIndex((l) => y + wave < l.until);
  return found < 0 ? LAYERS.length - 1 : found;
};

export interface Relic {
  treasure: Treasure;
  cells: number[];
  /** ここが全部空けば掘り出せる、という周りのマス */
  rim: number[];
  found: boolean;
}

export interface World {
  /** 残りの固さ。0 は水 */
  hp: Float32Array;
  /** 遺物のマスは、何番目の遺物か+1。泡で壊れない */
  relic: Uint8Array;
  relics: Relic[];
  /** 画面を描き直すマス */
  dirty: Set<number>;
}

export function newWorld(): World {
  const hp = new Float32Array(WIDTH * HEIGHT);
  const relic = new Uint8Array(WIDTH * HEIGHT);
  for (let y = SURFACE; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) hp[y * WIDTH + x] = LAYERS[layerAt(x, y)].hp;
  }
  const relics = TREASURES.map((treasure, index) => {
    const cells: number[] = [];
    treasure.art.forEach((row, ay) => Array.from(row).forEach((ch, ax) => {
      if (ch !== '#') return;
      for (let dy = 0; dy < treasure.scale; dy++) {
        for (let dx = 0; dx < treasure.scale; dx++) {
          const i = (treasure.y + ay * treasure.scale + dy) * WIDTH + treasure.x + ax * treasure.scale + dx;
          cells.push(i);
          relic[i] = index + 1;
        }
      }
    }));
    return { treasure, cells, rim: [] as number[], found: false };
  });
  relics.forEach((r) => {
    const rim = new Set<number>();
    r.cells.forEach((i) => [i - 1, i + 1, i - WIDTH, i + WIDTH].forEach((n) => { if (!relic[n]) rim.add(n); }));
    r.rim = [...rim];
  });
  return { hp, relic, relics, dirty: new Set() };
}

export const exposed = (world: World, relic: { rim: number[] }): number =>
  relic.rim.reduce((n, i) => n + (world.hp[i] <= 0 ? 1 : 0), 0) / relic.rim.length;

/** 周りがこの割合まで空いたら引き上げる */
export const RECOVER_AT = 0.7;
