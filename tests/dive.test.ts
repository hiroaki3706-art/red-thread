import { describe, expect, it } from 'vitest';
import { buy, grant, newGame, price, update, UPGRADES, type Upgrade } from '../src/dive/sim';
import { TREASURES } from '../src/dive/treasures';
import { newWorld, HEIGHT, SURFACE, WIDTH } from '../src/dive/world';

const IDS = Object.keys(UPGRADES) as Upgrade[];

/** 指で呼ばず、安いものから買うだけのプレイ */
function autoPlay() {
  const game = newGame();
  const found: [string, number][] = [];
  while (!game.cleared && game.time < 1200) {
    for (const event of update(game, 1 / 30)) {
      if (event.type !== 'found') continue;
      found.push([event.relic.treasure.id, Math.round(game.time)]);
      grant(game, 'balls');
    }
    const cheapest = IDS.filter((id) => game.levels[id] < UPGRADES[id].max).sort((a, b) => price(game, a) - price(game, b))[0];
    if (cheapest) buy(game, cheapest);
  }
  return { time: game.time, found };
}

describe('dive', () => {
  it('buries every treasure inside the sea floor without overlap', () => {
    const world = newWorld();
    for (const t of TREASURES) {
      expect(t.y).toBeGreaterThan(SURFACE);
      expect(t.y + t.art.length * t.scale).toBeLessThan(HEIGHT);
      expect(t.x + Math.max(...t.art.map((r) => r.length)) * t.scale).toBeLessThan(WIDTH);
    }
    const total = world.relics.reduce((n, r) => n + r.cells.length, 0);
    expect(world.relic.filter(Boolean)).toHaveLength(total);
  });

  it('can be finished in a few minutes even without steering', () => {
    const result = autoPlay();
    console.log('dive', Math.round(result.time), JSON.stringify(result.found));
    expect(result.found.map(([id]) => id)).toContain('heart');
    expect(result.time).toBeGreaterThan(150);
    expect(result.time).toBeLessThan(600);
    expect(result.found[0][1]).toBeLessThan(90);
  }, 60_000);

  it('does not sell what you cannot afford', () => {
    const game = newGame();
    expect(buy(game, 'balls')).toBe(false);
  });
});
