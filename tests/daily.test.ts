import { describe, expect, it } from 'vitest';
import { generate } from '../src/virus/daily/generate';
import type { Step } from '../src/virus/daily/modules';
import { markCleared, rollOver } from '../src/virus/daily/record';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup } from '../src/virus/rules';
import type { Stage, State } from '../src/virus/types';

const SEEDS = Array.from({ length: 1000 }, (_, i) => 20270000 + i);

function apply(stage: Stage, state: State, [op, id = '']: Step) {
  if (op === 'kill') return kill(stage, state, id);
  if (op === 'delete') return deleteFile(stage, state, id);
  if (op === 'repair') return repair(stage, state, id);
  if (op === 'off') return toggleStartup(stage, state, id);
  if (op === 'offline') return toggleNetwork(stage, state);
  return setSuspended(stage, state, id, true);
}

describe('daily puzzles', () => {
  it('are all solvable with their own solution', () => {
    for (const seed of SEEDS) {
      const { stage, solution } = generate(seed, 'test');
      let state = initialState(stage);
      for (const step of solution) {
        const result = apply(stage, state, step);
        expect(result.outcome, `seed ${seed} ${step.join(' ')}: ${result.message}`).toBe('ok');
        state = result.state;
      }
      expect(reboot(stage, state).outcome, `seed ${seed}`).toBe('cleared');
    }
  });

  it('can be judged from the genuine file list alone', () => {
    for (const seed of SEEDS) {
      const { stage } = generate(seed, 'test');
      const list = stage.files.find((f) => f.id === 'list')?.content ?? '';
      for (const f of stage.files.filter((x) => x.kind !== 'data')) {
        const listed = list.includes(`${f.name}  ${f.folder}  ${f.hash}`);
        expect(listed, `seed ${seed} ${f.folder}\\${f.name}`).toBe(f.kind === 'app' || f.kind === 'system');
      }
      const paths = stage.files.map((f) => `${f.folder}\\${f.name}`);
      expect(new Set(paths).size, `seed ${seed}`).toBe(paths.length);
      const pids = stage.procs.map((p) => p.pid);
      expect(new Set(pids).size, `seed ${seed}`).toBe(pids.length);
      expect(reboot(stage, initialState(stage)).outcome).toBe('revived');
    }
  });

  it('gives everyone the same puzzle on the same day', () => {
    expect(generate(20261227, 'a')).toEqual(generate(20261227, 'a'));
    expect(generate(20261227, 'a').stage.files).not.toEqual(generate(20261228, 'a').stage.files);
  });
});

describe('daily streak', () => {
  const cleared = markCleared(rollOver({}, '2027-01-01'));
  it('counts consecutive days and resets after a gap', () => {
    expect(cleared.streak).toBe(1);
    expect(markCleared(cleared).streak).toBe(1);
    expect(markCleared(rollOver(cleared, '2027-01-02')).streak).toBe(2);
    expect(rollOver(cleared, '2027-01-03').streak).toBe(0);
  });
});
