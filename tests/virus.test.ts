import { describe, expect, it } from 'vitest';
import { deleteFile, initialState, kill, reboot, setSuspended, toggleStartup } from '../src/virus/rules';
import { STAGES } from '../src/virus/stages';
import type { Result, Stage, State } from '../src/virus/types';

type Step = [op: 'suspend' | 'kill' | 'delete' | 'off', id: string];

function play(stage: Stage, steps: Step[]): Result {
  let state: State = initialState(stage);
  for (const [op, id] of steps) {
    const result = op === 'kill' ? kill(stage, state, id)
      : op === 'delete' ? deleteFile(stage, state, id)
      : op === 'off' ? toggleStartup(stage, state, id)
      : setSuspended(stage, state, id, true);
    expect(result.outcome, `${op} ${id}: ${result.message}`).toBe('ok');
    state = result.state;
  }
  return reboot(stage, state);
}

const SOLUTIONS: Step[][] = [
  [['kill', 'p-fake'], ['delete', 'fake'], ['off', 's-fake']],
  [['suspend', 'p-a'], ['kill', 'p-b'], ['kill', 'p-a'], ['delete', 'a'], ['delete', 'b'], ['delete', 'bat'], ['delete', 'bak'], ['off', 's-bat']],
  [['suspend', 'p-mom'], ['kill', 'p-c1'], ['kill', 'p-c2'], ['kill', 'p-mom'], ['delete', 'mom'], ['delete', 'c1'], ['delete', 'c2'], ['delete', 'vbs'], ['off', 's-host'], ['off', 's-vbs']],
];

describe('virus stages', () => {
  it.each(STAGES.map((s, i) => [s.title, i]))('%s can be solved', (_title, i) => {
    expect(play(STAGES[i], SOLUTIONS[i]).outcome).toBe('cleared');
  });

  it('revives a guarded process until its guard is suspended', () => {
    const stage = STAGES[1];
    expect(kill(stage, initialState(stage), 'p-a').outcome).toBe('revived');
  });

  it('brings the virus back when the scheduled task is left behind', () => {
    const result = play(STAGES[1], SOLUTIONS[1].filter(([op, id]) => !(op === 'off' && id === 's-bat') && id !== 'bat'));
    expect(result.outcome).toBe('revived');
    expect(result.state.deleted).not.toContain('a');
  });

  it('punishes killing the parent first, or deleting a genuine file', () => {
    const last = STAGES[2];
    expect(kill(last, initialState(last), 'p-mom').outcome).toBe('destroyed');
    const second = STAGES[1];
    const stopped = kill(second, initialState(second), 'p-kbd').state;
    expect(deleteFile(second, stopped, 'kbd').outcome).toBe('destroyed');
  });

  it('refuses to delete a file in use', () => {
    expect(deleteFile(STAGES[0], initialState(STAGES[0]), 'fake').outcome).toBe('refused');
  });
});
