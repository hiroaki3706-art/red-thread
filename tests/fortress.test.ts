import { describe, expect, it } from 'vitest';
import { act, blocked, createBattle, resultOf, simulate, succeeds, type Action } from '../src/fortress/game/battle';
import { npcAttack, npcPlayer } from '../src/fortress/game/npc';
import { apply, income, isActions, isCommand, newPlayer, outcomeOf, settleDefender } from '../src/fortress/game/rules';
import { solve } from '../src/fortress/game/solver';
import { localBackend } from '../src/fortress/net/local';

const player = () => newPlayer('p', 'name', 0);
const start = () => createBattle(player().defense, player().tools);
const run = (actions: string) => actions.split(' ').map((a) => ({ type: a.split(':')[0], host: a.split(':')[1] }) as Action);

describe('hacking rules', () => {
  it('requires a scan and a path before attacking', () => {
    const b = start();
    expect(blocked(b, { type: 'exploit', host: 'mail' })).not.toBe('');
    expect(blocked(b, { type: 'scan', host: 'db' })).not.toBe('');
    expect(act(b, { type: 'scan', host: 'mail' }).error).toBe('');
    expect(blocked(b, { type: 'exploit', host: 'mail' })).toBe('');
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
    act(b, { type: 'exploit', host: 'web' });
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
    act(b, { type: 'privesc', host: 'decoy' });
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
    const after = settleDefender(p, outcomeOf({ stars: 3, percent: 100, looted: 1, trace: 10, caught: false }, 5000, 0, 50), 0);
    expect(after.coins).toBe(80);
    expect(after.shieldUntil).toBeGreaterThan(0);
  });

  it('rejects malformed messages', () => {
    expect(isCommand({ type: 'harden', host: 'decoy', stat: 'patch' })).toBe(false);
    expect(isCommand({ type: 'control', control: 'magic' })).toBe(false);
    expect(isActions([{ type: 'scan', host: 'moon' }])).toBe(false);
  });
});

describe('offline play', () => {
  it('keeps the save and settles a raid once', async () => {
    const store = new Map<string, string>();
    const backend = localBackend({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) }, () => 0);
    const [target] = await backend.targets();
    const raid = await backend.startRaid(target.id);
    const { outcome } = await backend.finishRaid(raid.id, run('phish:pc'));
    expect(outcome.result.stars).toBeGreaterThanOrEqual(0);
    await expect(backend.finishRaid(raid.id, [])).rejects.toThrow();
  });
});
