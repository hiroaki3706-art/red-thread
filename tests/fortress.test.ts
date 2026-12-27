import { describe, expect, it } from 'vitest';
import { act, createBattle, resultOf, simulate, tick, type Action } from '../src/fortress/game/battle';
import { BUILDINGS, GRID } from '../src/fortress/game/content';
import { npcAttack, npcPlayer } from '../src/fortress/game/npc';
import { apply, armySize, capacity, countOf, income, isActions, isCommand, limitOf, newPlayer, outcomeOf, settleDefender } from '../src/fortress/game/rules';
import { localBackend } from '../src/fortress/net/local';

const player = () => ({ ...newPlayer('p', 'name', 0), army: { worm: 4, trojan: 1, spyware: 1, ransom: 0, ddos: 1 } });
const rush: Action[] = ['trojan', 'ddos', 'spyware', 'worm', 'worm', 'worm', 'worm'].map((unit, i) => ({ t: i * 5, unit: unit as 'worm', x: 4, y: 0 }));
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};

describe('battle', () => {
  it('gives the same result every time', () => {
    const p = player();
    const a = simulate(p.base, p.levels, p.army, rush);
    const b = simulate(p.base, p.levels, p.army, rush);
    expect(resultOf(a)).toEqual(resultOf(b));
    expect(a.tick).toBe(b.tick);
  });

  it('matches playing it tick by tick', () => {
    const p = player();
    const live = createBattle(p.base, p.levels, p.army);
    let next = 0;
    for (let t = 0; t < 750; t++) {
      while (next < rush.length && rush[next].t <= live.tick) expect(act(live, rush[next++])).toBe('');
      tick(live);
    }
    expect(resultOf(live)).toEqual(resultOf(simulate(p.base, p.levels, p.army, rush)));
  });

  it('only lets attackers in from the edge, and only with what they brought', () => {
    const p = player();
    const b = createBattle(p.base, p.levels, p.army);
    expect(act(b, { t: 0, unit: 'worm', x: 4, y: 4 })).not.toBe('');
    expect(act(b, { t: 0, unit: 'ransom', x: 0, y: 0 })).not.toBe('');
  });

  it('can damage CPU bases at every strength without always winning', () => {
    const percent = (trophies: number) => {
      let sum = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const def = npcPlayer(seed, trophies, 0);
        const { player: foe, actions } = npcAttack(seed * 7, def);
        sum += resultOf(simulate(def.base, foe.levels, foe.army, actions)).percent;
      }
      return sum / 20;
    };
    const table = [0, 150, 300, 500].map(percent);
    console.log('average destruction by defender trophies', table);
    table.forEach((percent) => {
      expect(percent).toBeGreaterThan(5);
      expect(percent).toBeLessThan(90);
    });
  });
});

describe('building and upgrading', () => {
  it('keeps to the limits and the coins', () => {
    let p = { ...player(), coins: 10_000 };
    for (let x = 1; x < GRID - 1; x++) p = apply(p, { type: 'build', building: 'vault', x, y: 7 }, 0).player;
    expect(countOf(p.base, 'vault')).toBe(limitOf(p.base, 'vault'));
    expect(apply({ ...player(), coins: 0 }, { type: 'build', building: 'firewall', x: 1, y: 1 }, 0).error).toContain('コイン');
    expect(apply(player(), { type: 'build', building: 'firewall', x: 0, y: 0 }, 0).error).not.toBe('');
  });

  it('requires the core before other upgrades', () => {
    const p = { ...player(), coins: 10_000 };
    const vault = p.base.find((b) => b.type === 'vault')!;
    expect(apply(p, { type: 'upgrade', id: vault.id }, 0).error).toContain('管理サーバー');
    const core = apply(p, { type: 'upgrade', id: 1 }, 0).player;
    expect(apply(core, { type: 'upgrade', id: vault.id }, 0).error).toBe('');
    expect(capacity(core.base)).toBeGreaterThan(capacity(p.base));
    expect(BUILDINGS.vault.hp[1]).toBeGreaterThan(BUILDINGS.vault.hp[0]);
  });

  it('keeps the army within capacity and caps idle income', () => {
    let p = newPlayer('p', 'name', 0);
    for (let i = 0; i < 30; i++) p = apply(p, { type: 'army', unit: 'worm', delta: 1 }, 0).player;
    expect(armySize(p.army)).toBeLessThanOrEqual(capacity(p.base));
    expect(income(p, 100 * 3_600_000)).toBe(income(p, 12 * 3_600_000));
  });

  it('never takes more than a fifth of the defender coins', () => {
    const p = { ...player(), coins: 100, trophies: 50 };
    const after = settleDefender(p, outcomeOf({ percent: 100, stars: 3, looted: 1 }, 5000, 0, 50), 0);
    expect(after.coins).toBe(80);
    expect(after.shieldUntil).toBeGreaterThan(0);
  });

  it('rejects malformed messages', () => {
    expect(isCommand({ type: 'build', building: 'nuke', x: 1, y: 1 })).toBe(false);
    expect(isCommand({ type: 'army', unit: 'worm', delta: 50 })).toBe(false);
    expect(isActions([{ t: 5, unit: 'worm', x: 0, y: 0 }, { t: 1, unit: 'worm', x: 0, y: 0 }])).toBe(false);
    expect(isActions(rush)).toBe(true);
  });
});

describe('offline play', () => {
  it('offers targets, pays out a raid, and records CPU visits', async () => {
    let now = 0;
    const game = localBackend(memory(), () => now);
    const [first] = await game.targets();
    const raid = await game.startRaid(first.id);
    const done = await game.finishRaid(raid.id, rush);
    expect(done.outcome.result.percent).toBeGreaterThanOrEqual(0);
    await expect(game.finishRaid(raid.id, rush)).rejects.toThrow();
    now = 3 * 3_600_000;
    await game.me();
    expect((await game.defenses()).length).toBe(1);
  });
});
