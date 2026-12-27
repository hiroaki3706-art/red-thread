import { describe, expect, it } from 'vitest';
import { createRng } from '../src/logic/rules';
import { runCommand } from '../src/virus/console/run';
import { generate } from '../src/virus/daily/generate';
import { CPU_PACE, cpuMove } from '../src/virus/heist/cpu';
import { normalize } from '../src/virus/base/profile';
import {
  DURATION, NO_DEFENSE, asDefense, bruteSeconds, createHeist, damageOf, isHeist, mailSeconds, play, step, type Defense, type Heist, type Move,
} from '../src/virus/heist/engine';
import { advise } from '../src/virus/heist/guide';
import { initialState } from '../src/virus/rules';

const run = (h: Heist, seconds: number) => {
  let next = h;
  for (let i = 0; i < seconds; i++) next = step(next);
  return next;
};
const move = (h: Heist, m: Move) => {
  const result = play(h, m);
  expect(result.error, m.type).toBe('');
  return result.state;
};

function intrude(): Heist {
  let h = move(createHeist(), { type: 'phish', lure: 0, disguise: 0 });
  h = run(h, 19);
  h = run(move(h, { type: 'scan' }), 6);
  return h;
}

describe('information heist', () => {
  it('lets the attacker get in and steal', () => {
    let h = intrude();
    expect(h.scanned).toBe(true);
    h = run(move(h, { type: 'steal', id: 'passwords', speed: 'fast' }), 4);
    expect(damageOf(h)).toBeGreaterThanOrEqual(18);
  });

  it('can be stopped by the defender at each stage', () => {
    let h = move(createHeist(), { type: 'phish', lure: 1, disguise: 1 });
    h = move(h, { type: 'trash', mail: h.mails.find((m) => m.evil)!.id });
    expect(run(h, 30).implant).toBeNull();

    let inside = move(intrude(), { type: 'steal', id: 'customers', speed: 'stealth' });
    inside = move(inside, { type: 'block', ip: inside.ip });
    expect(run(inside, 10).secrets[0].sent).toBe(0);
    expect(play(inside, { type: 'steal', id: 'customers', speed: 'fast' }).error).not.toBe('');
  });

  it('brings the implant back while its autorun stays', () => {
    let h = run(move(intrude(), { type: 'persist' }), 9);
    h = move(h, { type: 'kill', pid: h.implant!.pid });
    expect(run(h, 11).implant?.running).toBe(true);
    h = move(h, { type: 'unrun', name: h.implant!.name });
    expect(run(h, 30).implant?.running).toBe(false);
  });

  it('charges the defender for breaking legitimate things', () => {
    const h = move(createHeist(), { type: 'kill', pid: 532 });
    expect(damageOf(h)).toBeGreaterThan(0);
  });

  it('always finishes, and both CPUs can play', () => {
    const wins = { attacker: 0, defender: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const random = createRng(seed);
      let h = createHeist();
      for (let t = 0; t < DURATION && !h.winner; t++) {
        h = step(h);
        for (const side of ['attacker', 'defender'] as const) {
          if (h.winner || h.time % CPU_PACE[side] !== 0) continue;
          const m = cpuMove(h, side, random);
          if (m) h = play(h, m).state;
        }
      }
      expect(h.winner, `seed ${seed}`).not.toBeNull();
      expect(isHeist(h)).toBe(true);
      wins[h.winner!]++;
    }
    console.log(wins);
  });
});

describe('PC security', () => {
  const full: Defense = { filter: 3, auth: 3, antivirus: 3, firewall: 3, encryption: 3 };

  it('makes every way in slower', () => {
    let h = move(createHeist(full), { type: 'brute', disguise: 0 });
    expect(run(h, bruteSeconds(NO_DEFENSE) + 1).implant).toBeNull();
    h = move(createHeist(full), { type: 'phish', lure: 0, disguise: 0 });
    expect(run(h, mailSeconds(NO_DEFENSE) + 1).implant?.running).toBe(false);
    expect(createHeist(full).secrets.find((s) => s.id === 'passwords')?.encrypted).toBe(true);
  });

  it('finds the implant by itself and removes it in one step', () => {
    let h = run(move(createHeist(full), { type: 'brute', disguise: 0 }), bruteSeconds(full) + 31);
    expect(h.implant?.found).toBe(true);
    expect(h.alerts.some((a) => a.side === 'defender' && a.level === 'danger')).toBe(true);
    h = move(h, { type: 'quarantine' });
    expect(h.implant).toBeNull();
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

describe('guide', () => {
  it('points at the next thing to do', () => {
    expect(advise(createHeist(), 'attacker').win).toBe('侵入');
    expect(advise(createHeist(), 'defender').win).toBe('守るファイル');
    const h = move(createHeist(), { type: 'phish', lure: 0, disguise: 0 });
    expect(advise(h, 'defender').win).toBe('受信トレイ');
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
