import { describe, expect, it } from 'vitest';
import { createSession, execute, replay, scoreOf } from '../src/fortress/game/field/engine';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);

describe('潜入調査', () => {
  it('どの会社も、開いている2つの入り口のどちらからでも解ける', () => {
    for (const seed of SEEDS) {
      const c = createSession(seed).case;
      expect(c.open).toHaveLength(2);
      for (const route of c.open) {
        const s = replay(seed, c.solutions[route]!);
        expect([seed, route, s.result]).toEqual([seed, route, 'win']);
        expect(scoreOf(s).grade).toBe('S');
      }
    }
  });

  it('目的と閉じた入り口は、会社ごとに変わる', () => {
    const cases = SEEDS.map((seed) => createSession(seed).case);
    expect(new Set(cases.map((c) => c.objective.kind)).size).toBe(3);
    expect(new Set(cases.map((c) => c.open.join())).size).toBe(3);
    expect(new Set(cases.map((c) => c.company)).size).toBeGreaterThan(5);
  });

  it('社内の機器には外から届かない', () => {
    const s = createSession(1);
    execute(s, `ssh share@${s.case.hosts.int.ip}`);
    expect(s.auth).toBeNull();
  });

  it('失敗を重ねると回線を抜かれ、それ以上は操作できない', () => {
    const s = createSession(1);
    for (let i = 0; i < 8; i++) {
      execute(s, `ssh root@${s.case.hosts.www.ip}`);
      execute(s, 'wrong');
    }
    expect(s.result).toBe('lose');
    expect(execute(s, 'help')).toEqual([]);
  });

  it('管理者の点検の時間に社内にいると、見つかって締め出される', () => {
    const c = createSession(1).case;
    const s = replay(1, c.solutions[c.open[0]]!.slice(0, -c.objective.paths.length || -1));
    expect(s.shells.some((x) => x.host === 'int')).toBe(true);
    for (let i = 0; i < 13; i++) execute(s, 'wait');
    expect(s.shells.some((x) => x.host === 'int')).toBe(false);
    expect(s.alert).toBeGreaterThanOrEqual(40);
  });
});
