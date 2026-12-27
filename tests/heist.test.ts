import { describe, expect, it } from 'vitest';
import { createRng } from '../src/logic/rules';
import { runCommand } from '../src/virus/console/run';
import { normalize } from '../src/virus/base/profile';
import { generate } from '../src/virus/daily/generate';
import { cpuMove } from '../src/virus/heist/cpu';
import {
  DURATION, NO_DEFENSE, asDefense, bruteSeconds, createHeist, damageOf, isHeist, isMove, lootOf, mailSeconds, play, procsOf, step,
  type Defense, type Heist, type Move, type Side,
} from '../src/virus/heist/engine';
import { RANKS, points, rankDefense, rankOf } from '../src/virus/heist/ranks';
import { LESSONS, advance, startTutorial } from '../src/virus/heist/tutorial';
import { LEGIT_PROCS } from '../src/virus/heist/world';
import { initialState } from '../src/virus/rules';

const full: Defense = { filter: 3, auth: 3, antivirus: 3, firewall: 3, encryption: 3 };
const run = (h: Heist, seconds: number) => {
  let next = h;
  for (let i = 0; i < seconds; i++) next = step(next);
  return next;
};
const move = (h: Heist, m: Move) => {
  const result = play(h, m);
  expect(result.error, m.type).toBe('');
  expect(isMove(m), m.type).toBe(true);
  return result.state;
};
/** 作業を始めて、終わるまで進める */
const work = (h: Heist, m: Move) => {
  let next = move(h, m);
  while (next.tasks.attacker || next.tasks.defender) next = step(next);
  return next;
};
const intrude = () => work(work(createHeist(), { type: 'brute', disguise: 0 }), { type: 'scan' });
const defenderAlerts = (h: Heist) => h.alerts.filter((a) => a.side === 'defender' && a.title !== '新着メール');

describe('information heist', () => {
  it('lets the attacker get in by mail and steal', () => {
    let h = run(move(createHeist(), { type: 'phish', lure: 0, disguise: 0 }), 19);
    h = work(h, { type: 'scan' });
    h = run(move(h, { type: 'steal', id: 'passwords', speed: 'fast' }), 4);
    expect(damageOf(h)).toBeGreaterThanOrEqual(18);
  });

  it('says nothing to a defender who has no protection', () => {
    let h = intrude();
    h = run(move(h, { type: 'steal', id: 'customers', speed: 'fast' }), 30);
    expect(defenderAlerts(h)).toEqual([]);
    let guarded = work(work(createHeist(full), { type: 'brute', disguise: 0 }), { type: 'scan' });
    guarded = run(move(guarded, { type: 'steal', id: 'customers', speed: 'fast' }), 30);
    expect(defenderAlerts(guarded).length).toBeGreaterThan(0);
  });

  it('reveals details only after inspecting', () => {
    let h = intrude();
    const key = `p:${h.implant!.pid}`;
    h = move(h, { type: 'inspect', target: key });
    expect(h.inspected).not.toContain(key);
    expect(run(h, 3).inspected).toContain(key);
    expect(procsOf(h)).toHaveLength(LEGIT_PROCS.length + 1);
  });

  it('can be stopped, and comes back while its autorun stays', () => {
    let h = work(intrude(), { type: 'persist' });
    h = move(h, { type: 'kill', pid: h.implant!.pid });
    expect(run(h, 11).implant?.running).toBe(true);
    h = move(h, { type: 'unrun', name: h.implant!.name });
    expect(run(h, 30).implant?.running).toBe(false);
  });

  it('lets an administrator hide the traces and keep a way back in', () => {
    let h = work(intrude(), { type: 'escalate' });
    h = work(h, { type: 'account' });
    h = work(h, { type: 'wipe' });
    expect(h.log).toHaveLength(1);
    h = move(h, { type: 'kill', pid: h.implant!.pid });
    h = work(h, { type: 'password' });
    expect(work(h, { type: 'brute', disguise: 1 }).implant?.running).toBe(true);
    const locked = move(h, { type: 'deluser', name: 'support_svc' });
    expect(play(locked, { type: 'brute', disguise: 1 }).error).not.toBe('');
  });

  it('reads encrypted files only with the recorded key', () => {
    let h = work(intrude(), { type: 'encrypt', id: 'design' });
    expect(play(h, { type: 'steal', id: 'design', speed: 'fast' }).error).not.toBe('');
    h = work(h, { type: 'keylog' });
    h = run(move(h, { type: 'steal', id: 'design', speed: 'fast' }), 5);
    expect(damageOf(h)).toBeGreaterThan(0);
  });

  it('halves what has to be sent when packed', () => {
    const h = work(intrude(), { type: 'pack', id: 'customers' });
    expect(h.secrets.find((s) => s.id === 'customers')?.size).toBe(24);
  });

  it('turns a stolen decoy into a trap', () => {
    let h = work(intrude(), { type: 'decoy' });
    const seen = work(h, { type: 'peek', id: 'decoy' });
    expect(seen.attackLog.join()).toContain('囮です');
    h = run(move(h, { type: 'steal', id: 'decoy', speed: 'fast' }), 13);
    expect(damageOf(h)).toBe(0);
    expect(lootOf(h)).toBeGreaterThan(0);
    expect(h.implant?.found).toBe(true);
    expect(move(h, { type: 'quarantine' }).implant).toBeNull();
  });

  it('charges the defender for breaking legitimate things', () => {
    expect(damageOf(move(createHeist(), { type: 'kill', pid: 532 }))).toBeGreaterThan(0);
    expect(damageOf(move(createHeist(), { type: 'deluser', name: 'backup_svc' }))).toBeGreaterThan(0);
  });
});

describe('CPU', () => {
  it('always finishes at every rank', () => {
    const table = RANKS.map((rank) => {
      let attacker = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const random = createRng(seed);
        let h = createHeist(rankDefense(rank));
        for (let t = 0; t < DURATION && !h.winner; t++) {
          h = step(h);
          for (const side of ['attacker', 'defender'] as Side[]) {
            if (h.winner || h.time % rank.pace[side] !== 0) continue;
            const m = cpuMove(h, side, rank, random);
            if (m) h = play(h, m).state;
          }
        }
        expect(h.winner, `${rank.name} ${seed}`).not.toBeNull();
        expect(isHeist(h)).toBe(true);
        if (h.winner === 'attacker') attacker++;
      }
      return `${rank.name} ${attacker}/40`;
    });
    console.log(table.join(' | '));
  });
});

describe('ranks', () => {
  it('moves points by result and by how strong the rival is', () => {
    expect(rankOf(0).name).toBe('ブロンズ');
    expect(rankOf(400).name).toBe('プラチナ');
    expect(points(true, 100, 100)).toBe(30);
    expect(points(true, 0, 750)).toBeGreaterThan(30);
    expect(points(false, 750, 0)).toBeLessThan(-15);
  });
});

describe('tutorial', () => {
  it('can be completed as the attacker', () => {
    let p = startTutorial('attacker');
    const act = (m: Move, seconds: number) => { p = advance('attacker', { ...p, heist: run(move(p.heist, m), seconds) }); };
    act({ type: 'phish', lure: 0, disguise: 0 }, 1);
    p = advance('attacker', { ...p, heist: run(p.heist, mailSeconds(NO_DEFENSE)) });
    act({ type: 'scan' }, 5);
    act({ type: 'peek', id: 'passwords' }, 4);
    act({ type: 'steal', id: 'passwords', speed: 'stealth' }, 12);
    act({ type: 'escalate' }, 10);
    act({ type: 'wipe' }, 6);
    expect(p.lesson).toBe(LESSONS.attacker.length);
  });

  it('can be completed as the defender', () => {
    let p = startTutorial('defender');
    const act = (m: Move, seconds = 0) => { p = advance('defender', { ...p, heist: run(move(p.heist, m), seconds) }); };
    const evil = p.heist.mails.find((m) => m.evil)!;
    p = advance('defender', { ...p, heist: run(p.heist, mailSeconds(NO_DEFENSE) * 2) });
    expect(p.heist.implant).toBeNull();
    act({ type: 'inspect', target: `m:${evil.id}` }, 3);
    act({ type: 'trash', mail: evil.id });
    expect(p.lesson).toBe(2);
    act({ type: 'inspect', target: `c:${p.heist.ip}` }, 3);
    act({ type: 'inspect', target: `p:${p.heist.implant!.pid}` }, 3);
    act({ type: 'unrun', name: p.heist.implant!.name });
    act({ type: 'kill', pid: p.heist.implant!.pid });
    act({ type: 'block', ip: p.heist.ip });
    act({ type: 'encrypt', id: 'customers' }, 12);
    expect(p.lesson).toBe(LESSONS.defender.length);
    expect(p.heist.winner).toBeNull();
    expect(bruteSeconds(NO_DEFENSE)).toBeGreaterThan(0);
  });
});

describe('PC security', () => {
  it('makes every way in slower', () => {
    const h = move(createHeist(full), { type: 'brute', disguise: 0 });
    expect(run(h, bruteSeconds(NO_DEFENSE) + 1).implant).toBeNull();
    const mail = move(createHeist(full), { type: 'phish', lure: 0, disguise: 0 });
    expect(run(mail, mailSeconds(NO_DEFENSE) + 1).implant).toBeNull();
    expect(createHeist(full).secrets.find((s) => s.id === 'passwords')?.encrypted).toBe(true);
  });

  it('rounds values received from the other player', () => {
    expect(asDefense({ auth: 99, filter: -1, firewall: 'x' })).toEqual({ ...NO_DEFENSE, auth: 3 });
  });

  it('carries old upgrades over and refunds the removed one', () => {
    const profile = normalize({ coins: 10, levels: { power: 2, cooling: 1, wall: 3 } as never });
    expect(profile.levels).toEqual({ ...NO_DEFENSE, encryption: 1, firewall: 3 });
    expect(profile.coins).toBe(360);
    expect(normalize(profile).coins).toBe(360);
  });
});

describe('command prompt', () => {
  const { stage } = generate(1, 'x');
  const state = initialState(stage);
  const type = (line: string, inspect = true) => runCommand(stage, state, line, { inspect });

  it('turns real commands into device actions', () => {
    const proc = stage.procs[0];
    expect(type(`taskkill /PID ${proc.pid} /F`).action).toEqual({ name: 'kill', id: proc.id });
    expect(type('ipconfig /release').action?.name).toBe('network');
    expect(type('shutdown /r').action?.name).toBe('reboot');
  });

  it('rejects unknown commands and hides hashes when not allowed', () => {
    expect(type('format c:').output[0]).toContain('認識されていません');
    expect(type('certutil -hashfile explorer.exe', false).output[0]).toContain('拒否');
  });
});
