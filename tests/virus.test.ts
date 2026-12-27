import { describe, expect, it } from 'vitest';
import { deleteFile, initialState, kill, reboot, setSuspended, toggleNetwork, toggleStartup, unlock } from '../src/virus/rules';
import { STAGES } from '../src/virus/stages';
import type { Result, Stage, State } from '../src/virus/types';

type Step = [op: 'suspend' | 'kill' | 'delete' | 'off' | 'offline' | 'unlock', id?: string];

function run(stage: Stage, steps: Step[]): State {
  let state = initialState(stage);
  for (const [op, id = ''] of steps) {
    const result = op === 'kill' ? kill(stage, state, id)
      : op === 'delete' ? deleteFile(stage, state, id)
      : op === 'off' ? toggleStartup(stage, state, id)
      : op === 'offline' ? toggleNetwork(stage, state)
      : op === 'unlock' ? unlock(stage, state, id, '2347')
      : setSuspended(stage, state, id, true);
    expect(result.outcome, `${stage.title} ${op} ${id}: ${result.message}`).toBe('ok');
    state = result.state;
  }
  return state;
}
const play = (stage: Stage, steps: Step[]): Result => reboot(stage, run(stage, steps));

const killDelete = (...ids: [proc: string, file: string][]): Step[] =>
  ids.flatMap(([p, f]): Step[] => [['kill', p], ['delete', f]]);
const pair = (a: string, b: string): Step[] => [['suspend', a], ['kill', b], ['kill', a]];

const SOLUTIONS: Step[][] = [
  [...killDelete(['p-fake', 'fake']), ['off', 's-fake']],
  [...killDelete(['p-a', 'a']), ['delete', 'bat'], ['delete', 'bak'], ['off', 's-bat']],
  [...pair('p-a', 'p-b'), ['delete', 'a'], ['delete', 'b'], ['off', 's-a']],
  [...killDelete(['p-a', 'a'], ['p-b', 'b']), ['off', 's-a'], ['off', 's-b']],
  [['suspend', 'p-mom'], ['kill', 'p-c1'], ['kill', 'p-c2'], ['kill', 'p-mom'], ['delete', 'mom'], ['delete', 'c1'], ['delete', 'c2'], ['off', 's-mom']],
  [...killDelete(['p-a', 'a']), ['delete', 'sync'], ['delete', 'font'], ['off', 's-a'], ['off', 's-sync'], ['off', 's-font']],
  [['offline'], ['off', 's-job'], ...killDelete(['p-miner', 'miner'])],
  [['offline'], ['off', 's-job'], ['off', 's-core'], ['off', 's-mom'],
    ['suspend', 'p-mom'], ['kill', 'p-child'], ['kill', 'p-mom'], ...pair('p-w1', 'p-w2'),
    ['delete', 'mom'], ['delete', 'child'], ['delete', 'w1'], ['delete', 'w2'], ['delete', 'seed'], ['unlock', 'core'], ['delete', 'core']],
];

describe('virus stages', () => {
  it('has a solution for every chapter', () => {
    expect(SOLUTIONS).toHaveLength(STAGES.length);
  });

  it.each(STAGES.map((s, i) => [s.title, i]))('%s can be solved', (_title, i) => {
    expect(play(STAGES[i], SOLUTIONS[i]).outcome).toBe('cleared');
  });

  it.each(STAGES.map((s, i) => [s.title, i]))('%s is not cleared by doing nothing', (_title, i) => {
    expect(play(STAGES[i], []).outcome).toBe('revived');
  });

  it('brings the virus back when the restoring task is left behind', () => {
    const result = play(STAGES[1], killDelete(['p-a', 'a']));
    expect(result.outcome).toBe('revived');
    expect(result.state.deleted).not.toContain('a');
  });

  it('revives a guarded process and refuses to suspend Windows itself', () => {
    const pairStage = STAGES[2];
    expect(kill(pairStage, initialState(pairStage), 'p-a').outcome).toBe('revived');
    expect(setSuspended(pairStage, initialState(pairStage), 'p-svchost', true).outcome).toBe('refused');
  });

  it('punishes killing the parent first, or deleting a genuine file', () => {
    expect(kill(STAGES[4], initialState(STAGES[4]), 'p-mom').outcome).toBe('destroyed');
    const second = STAGES[1];
    expect(deleteFile(second, kill(second, initialState(second), 'p-kbd').state, 'kbd').outcome).toBe('destroyed');
  });

  it('downloads the file again while the network is up', () => {
    const net = STAGES[6];
    const killed = run(net, [['kill', 'p-miner']]);
    expect(toggleStartup(net, killed, 's-job').outcome).toBe('refused');
    expect(deleteFile(net, killed, 'miner').outcome).toBe('revived');
    expect(play(net, [['offline'], ...killDelete(['p-miner', 'miner'])]).outcome).toBe('revived');
  });

  it('keeps the core locked until the right code is entered', () => {
    const last = STAGES[7];
    expect(deleteFile(last, initialState(last), 'core').outcome).toBe('refused');
    expect(unlock(last, initialState(last), 'core', '0202').outcome).toBe('refused');
  });
});
