import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/virus/console/run';
import type { Step } from '../src/virus/daily/modules';
import { BUDGET, applyRemote, remoteBlocked } from '../src/virus/duel/rules';
import { buildTrap, isPlan, planCost, planError, randomPlan, type Plan } from '../src/virus/duel/plan';
import { deleteFile, initialState, kill, reboot, setSuspended, toggleNetwork, toggleStartup } from '../src/virus/rules';
import type { Stage, State } from '../src/virus/types';

function solve(stage: Stage, solution: Step[]): State {
  let state = initialState(stage);
  for (const [op, id = ''] of solution) {
    const result = op === 'kill' ? kill(stage, state, id)
      : op === 'delete' ? deleteFile(stage, state, id)
        : op === 'suspend' ? setSuspended(stage, state, id, true)
          : op === 'offline' ? toggleNetwork(stage, state) : toggleStartup(stage, state, id);
    expect(result.outcome, `${op} ${id}: ${result.message}`).toBe('ok');
    state = result.state;
  }
  return state;
}

const plan: Plan = {
  seed: 3,
  units: [
    { name: 'lsass.exe', folder: 'temp', persist: 'task', action: 'ransom', extras: ['backup', 'hidden'] },
    { name: 'svch0st.exe', folder: 'appdata', persist: 'download', action: 'none', extras: ['guard', 'cloaked'] },
  ],
};

describe('duel traps', () => {
  it('are always solvable, whatever the attacker builds', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const random = randomPlan(seed, BUDGET + 6);
      expect(planError(random, BUDGET + 6), `seed ${seed}`).toBe('');
      expect(isPlan(random)).toBe(true);
      const { stage, solution } = buildTrap(random, 'x');
      expect(new Set(stage.procs.map((p) => p.pid)).size, `seed ${seed}`).toBe(stage.procs.length);
      expect(reboot(stage, initialState(stage)).outcome).toBe('revived');
      expect(reboot(stage, solve(stage, solution)).outcome, `seed ${seed}`).toBe('cleared');
    }
  });

  it('comes back if the backup is left behind', () => {
    const { stage, solution } = buildTrap(plan, 'x');
    const partial = solve(stage, solution.filter(([, id]) => id !== 'u0-bat' && id !== 'u0-bak'));
    expect(reboot(stage, partial).outcome).toBe('revived');
    expect(reboot(stage, solve(stage, solution)).outcome).toBe('cleared');
  });

  it('rejects designs over budget or with impossible options', () => {
    expect(planError(plan, 5)).toContain('予算');
    expect(planError({ seed: 1, units: [{ ...plan.units[0], persist: 'run' }] }, 99)).toContain('自己修復');
    expect(planCost(plan)).toBeGreaterThan(10);
    expect(isPlan({ seed: 1, units: [{ name: 'constructor' }] })).toBe(false);
  });

  it('keeps a way in through autoruns until they are removed', () => {
    const { stage } = buildTrap({ seed: 1, units: [{ name: 'svch0st.exe', folder: 'temp', persist: 'run', action: 'none', extras: [] }] }, 'x');
    let state = kill(stage, initialState(stage), 'p-u0').state;
    expect(remoteBlocked(stage, state)).toBe('');
    expect(applyRemote(stage, state, 'revive').state.procs['p-u0']).toBe('running');
    state = toggleStartup(stage, state, 's-u0').state;
    expect(remoteBlocked(stage, state)).toContain('足がかり');
  });

  it('lets the attacker interfere only while the defender is online', () => {
    const { stage } = buildTrap(plan, 'x');
    const state = initialState(stage);
    expect(applyRemote(stage, state, 'encrypt').state.encrypted).toBe(1);
    const offline = toggleNetwork(stage, state).state;
    expect(remoteBlocked(stage, offline)).toContain('通信');
    expect(applyRemote(stage, offline, 'encrypt').state.encrypted).toBe(0);
  });
});

describe('command prompt', () => {
  const { stage } = buildTrap(plan, 'x');
  const state = initialState(stage);
  const run = (line: string) => runCommand(stage, state, line, { inspect: true });

  it('turns real commands into device actions', () => {
    const pid = stage.procs.find((p) => p.id === 'p-u0')?.pid;
    expect(run(`taskkill /PID ${pid} /F`).action).toEqual({ name: 'kill', id: 'p-u0' });
    expect(run(`pssuspend ${pid}`).action).toEqual({ name: 'suspend', id: 'p-u0' });
    expect(run('ipconfig /release').action?.name).toBe('network');
    expect(run('shutdown /r').action?.name).toBe('reboot');
  });

  it('asks for a full path when names clash, and hides hashes when not allowed', () => {
    expect(run('del lsass.exe').action).toBeUndefined();
    expect(run('del "C:\\Users\\night\\AppData\\Temp\\lsass.exe"').action).toEqual({ name: 'delete', id: 'u0' });
    expect(runCommand(stage, state, 'certutil -hashfile cache0.dat', { inspect: false }).output[0]).toContain('拒否');
    expect(run('netstat -ano').output.length).toBeGreaterThan(1);
    expect(run('format c:').output[0]).toContain('認識されていません');
  });
});
