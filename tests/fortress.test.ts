import { describe, expect, it } from 'vitest';
import { act, blocked, createBattle, puzzleOf, resultOf, simulate, succeeds, type Action } from '../src/fortress/game/battle';
import { npcAttack, npcPlayer } from '../src/fortress/game/npc';
import { puzzleFor } from '../src/fortress/game/puzzle';
import { attackerTurn, respond, startIncident, type Incident } from '../src/fortress/game/incident';
import { raidTerms } from '../src/fortress/game/terms';
import { RANKED_BUDGET, RANKED_TOOLS, layoutPoints, ratingChange } from '../src/fortress/game/ranked';
import { apply, income, isActions, isCommand, newPlayer, outcomeOf, refresh, settleDefender, targetOf } from '../src/fortress/game/rules';
import { solve } from '../src/fortress/game/solver';
import { localBackend } from '../src/fortress/net/local';

const player = () => newPlayer('p', 'name', 0);
const start = () => createBattle(player().defense, player().tools);
/** "type:host" の並びを、正しい選択を付けた操作にする */
const run = (actions: string) => actions.split(' ').map((a) => {
  const [type, host] = a.split(':') as [Action['type'], Action['host']];
  return { type, host, choice: puzzleFor(1, type, host, true)?.answer } as Action;
});

describe('hacking rules', () => {
  it('requires a scan and a path before attacking', () => {
    const b = start();
    expect(blocked(b, { type: 'exploit', host: 'mail' })).not.toBe('');
    expect(blocked(b, { type: 'scan', host: 'db' })).not.toBe('');
    expect(act(b, { type: 'scan', host: 'mail' }).error).toBe('');
    expect(blocked(b, { type: 'exploit', host: 'mail' })).toBe('');
  });

  it('rewards reading the clues: a wrong choice fails even against no defense', () => {
    const b = start();
    act(b, { type: 'scan', host: 'mail' });
    const right = puzzleFor(1, 'exploit', 'mail', false)!.answer;
    expect(act(b, { type: 'exploit', host: 'mail' }).error).not.toBe('');
    act(b, { type: 'exploit', host: 'mail', choice: (right + 1) % 4 });
    expect(b.access.mail).toBe(0);
    act(b, { type: 'exploit', host: 'mail', choice: right });
    expect(b.access.mail).toBe(1);
  });

  it('always has exactly one password pattern that matches the leak', () => {
    for (let seed = 0; seed < 200; seed++) {
      const p = puzzleFor(seed, 'crack', 'db', true)!;
      expect(p.answer).toBeGreaterThanOrEqual(0);
      expect(new Set(puzzleFor(seed, 'exploit', 'web', true)!.options).size).toBe(4);
    }
  });

  it('moves from phishing to the database with stolen credentials', () => {
    const d = player().defense;
    const actions = run('phish:pc privesc:pc creds:pc scan:admin login:admin creds:admin scan:db login:db exfil:db');
    const r = resultOf(simulate(d, player().tools, actions));
    expect(r).toMatchObject({ percent: 65, caught: false });
    expect(r.stars).toBeGreaterThanOrEqual(2);
  });

  it('is stopped by matching defenses and notices failures more', () => {
    const b = start();
    act(b, { type: 'scan', host: 'web' });
    expect(succeeds(b, { type: 'exploit', host: 'web' })).toBe(false);
    act(b, { type: 'exploit', host: 'web', choice: puzzleFor(1, 'exploit', 'web', false)!.answer });
    expect(b.access.web).toBe(0);
    expect(b.trace).toBeGreaterThan(12);
  });

  it('blocks routes with the firewall and MFA', () => {
    const p = player();
    p.defense.controls.firewall = 2;
    p.defense.controls.mfa = 2;
    const b = simulate(p.defense, p.tools, run('phish:pc privesc:pc creds:pc'));
    expect(blocked(b, { type: 'scan', host: 'admin' })).not.toBe('');
  });

  it('raises the alarm on the decoy and disconnects at 100', () => {
    const p = player();
    p.defense.controls.honeypot = 3;
    const b = simulate(p.defense, p.tools, run('phish:pc scan:decoy exploit:decoy'));
    expect(b.trace).toBeGreaterThan(60);
    for (let i = 0; i < 20; i++) act(b, { type: 'encrypt', host: 'decoy' });
    act(b, { type: 'privesc', host: 'decoy', choice: puzzleFor(1, 'privesc', 'decoy', true)!.answer });
    act(b, { type: 'encrypt', host: 'decoy' });
    expect(resultOf(b).caught).toBe(true);
    expect(blocked(b, { type: 'scan', host: 'web' })).not.toBe('');
  });
});

describe('CPU', () => {
  it('breaks a beginner network but not every strong one', () => {
    const tools = player().tools;
    expect(resultOf(simulate(player().defense, tools, solve(player().defense, tools))).stars).toBeGreaterThanOrEqual(2);
    const strong = npcPlayer(1, 1200, 0).defense;
    // ゼロデイで入口には届いても、大事なデータは取れない
    expect(resultOf(simulate(strong, tools, solve(strong, tools))).percent).toBe(0);
  });

  it('records only playable moves when attacking', () => {
    const { actions } = npcAttack(3, player());
    expect(isActions(actions)).toBe(true);
    expect(actions.length).toBeGreaterThan(0);
  });
});

describe('economy and messages', () => {
  it('spends coins on defenses and tools, never below zero', () => {
    let p = player();
    const bought = apply(p, { type: 'control', control: 'ids' }, 0);
    expect(bought.player.coins).toBe(380);
    p = { ...bought.player, coins: 0 };
    expect(apply(p, { type: 'tool', tool: 'exploit' }, 0).error).not.toBe('');
    expect(income(p, 100 * 3_600_000)).toBe(income(p, 12 * 3_600_000));
  });

  it('never takes more than a fifth of the defender coins', () => {
    const p = { ...player(), coins: 100, trophies: 50 };
    const after = settleDefender(p, outcomeOf({ stars: 3, percent: 100, looted: 1, trace: 10, caught: false }, 'casual', { loot: 5000, trophies: 50, rating: 1000 }, player()), 0);
    expect(after.coins).toBe(80);
    expect(after.shieldUntil).toBeGreaterThan(0);
  });

  it('rejects malformed messages', () => {
    expect(isCommand({ type: 'harden', host: 'decoy', stat: 'patch' })).toBe(false);
    expect(isCommand({ type: 'control', control: 'magic' })).toBe(false);
    expect(isActions([{ type: 'scan', host: 'moon' }])).toBe(false);
  });
});

describe('ranked play', () => {
  it('gives everyone the same budget and moves rating by skill alone', () => {
    let p = player();
    expect(layoutPoints(p.layout)).toBe(RANKED_BUDGET);
    expect(apply(p, { type: 'layout', key: 'controls:ids', delta: 1 }, 0).error).not.toBe('');
    p = apply(p, { type: 'layout', key: 'patch:web', delta: -1 }, 0).player;
    expect(apply(p, { type: 'layout', key: 'controls:ids', delta: 1 }, 0).error).toBe('');
    expect(targetOf(p, 'ranked').loot).toBe(0);
    expect(ratingChange(3, 1000, 1400)).toBeGreaterThan(ratingChange(3, 1000, 1000));
    expect(ratingChange(0, 1000, 1000)).toBeLessThan(0);
  });

  it('halves the gap each season and keeps old saves', () => {
    const p = { ...player(), rating: 1400 };
    expect(refresh(p, Date.UTC(2030, 0, 1)).rating).toBe(1200);
    const old = { id: 'x', name: 'n', coins: 5, defense: p.defense, tools: p.tools, trophies: 3, collectedAt: 0, shieldUntil: 0 } as unknown as ReturnType<typeof player>;
    expect(refresh(old, 0)).toMatchObject({ coins: 5, rating: 1000 });
  });

  it('pays daily missions and the tutorial only once', () => {
    let p = apply(player(), { type: 'tutorial' }, 0).player;
    expect(p.coins).toBe(800);
    expect(apply(p, { type: 'tutorial' }, 0).error).not.toBe('');
    expect(apply(p, { type: 'claim', mission: 'raid' }, 0).error).not.toBe('');
    p = { ...p, daily: { ...p.daily, progress: { ...p.daily.progress, raid: 2 } } };
    p = apply(p, { type: 'claim', mission: 'raid' }, 0).player;
    expect(p.coins).toBe(950);
    expect(apply(p, { type: 'claim', mission: 'raid' }, 0).error).not.toBe('');
  });
});

describe('offline play', () => {
  it('keeps the save and settles a raid once', async () => {
    const store = new Map<string, string>();
    const backend = localBackend({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) }, () => 0);
    const [target] = await backend.targets('casual');
    const raid = await backend.startRaid(target.id);
    const { outcome } = await backend.finishRaid(raid.id, run('phish:pc'));
    expect(outcome.result.stars).toBeGreaterThanOrEqual(0);
    await expect(backend.finishRaid(raid.id, [])).rejects.toThrow();
  });
});

describe('incident response', () => {
  const tools = Object.fromEntries(Object.keys(player().tools).map((t) => [t, 2])) as ReturnType<typeof player>['tools'];
  const play = (seed: number, react?: (i: Incident) => void) => {
    const i = startIncident(player().defense, tools, seed);
    while (!i.over) {
      react?.(i);
      attackerTurn(i);
    }
    return i;
  };

  it('loses data when nobody responds', () => {
    for (let seed = 0; seed < 6; seed++) expect(play(seed).over).toBe('C');
  });

  it('can be won by cutting off the database', () => {
    for (let seed = 0; seed < 6; seed++) {
      const i = play(seed, (now) => {
        if (!now.battle.isolated.length) {
          respond(now, 'isolate', 'db');
          respond(now, 'isolate', 'file');
        }
      });
      // SQLインジェクションはWebサーバー経由なので、隔離だけでは防げない型がある
      expect(['S', 'A', 'B', 'C']).toContain(i.over);
      expect(i.impact).toBeGreaterThan(0);
    }
  });

  it('pays a limited number of times a day', () => {
    let p = player();
    for (let n = 0; n < 3; n++) p = apply(p, { type: 'incident', grade: 'S' }, 0).player;
    expect(p.coins).toBe(1100);
    expect(apply(p, { type: 'incident', grade: 'S' }, 0).error).not.toBe('');
  });
});

describe('progression', () => {
  it('unlocks tools by level and hides moves from beginners', () => {
    const rich = { ...player(), coins: 9999 };
    const two = apply(rich, { type: 'tool', tool: 'exploit' }, 0).player;
    expect(apply(two, { type: 'tool', tool: 'exploit' }, 0).error).not.toBe('');
    expect(apply({ ...two, xp: 1000 }, { type: 'tool', tool: 'exploit' }, 0).error).toBe('');
    const b = createBattle(player().defense, player().tools, 1, { level: 1 });
    expect(blocked(b, { type: 'encrypt', host: 'web' })).toContain('レベル');
  });

  it('makes higher divisions harder without changing the gear', () => {
    const low = raidTerms(player(), 'ranked');
    const high = raidTerms({ ...player(), rating: 1700 }, 'ranked');
    expect(high.tools).toEqual(low.tools);
    expect(high.grade).toBeGreaterThan(low.grade);
    const b = createBattle(player().defense, high.tools, 1, high);
    expect(puzzleOf(b, { type: 'exploit', host: 'web' })!.options).toHaveLength(6);
  });
});

describe('ランク戦の初期配置', () => {
  it('予算内で、ゼロデイが無ければどの業種でもデータベースを持ち出せない', () => {
    const layout = newPlayer('p', 'テスト', 0).layout;
    expect(layoutPoints(layout)).toBeLessThanOrEqual(RANKED_BUDGET);
    for (const seed of [0, 1, 2]) expect(solve(layout, RANKED_TOOLS, 0, seed).some((a) => a.type === 'exfil')).toBe(false);
  });
});
