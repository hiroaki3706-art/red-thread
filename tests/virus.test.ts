import { describe, expect, it } from 'vitest';
import { deleteFile, initialState, kill, reboot, setSuspended, repair, toggleNetwork, toggleStartup, unlock } from '../src/virus/rules';
import { HARD_STAGES, STAGES } from '../src/virus/stages';
import type { Result, Stage, State } from '../src/virus/types';

type Step = [op: 'suspend' | 'kill' | 'delete' | 'repair' | 'off' | 'offline' | 'unlock', id?: string];

function run(stage: Stage, steps: Step[]): State {
  let state = initialState(stage);
  for (const [op, id = ''] of steps) {
    const result = op === 'kill' ? kill(stage, state, id)
      : op === 'delete' ? deleteFile(stage, state, id)
      : op === 'off' ? toggleStartup(stage, state, id)
      : op === 'offline' ? toggleNetwork(stage, state)
      : op === 'repair' ? repair(stage, state, id)
      : op === 'unlock' ? unlock(stage, state, id, stage.files.find((f) => f.id === id)?.lock ?? '')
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

const HARD_SOLUTIONS: Step[][] = [
  [...killDelete(['p-inj', 'inj']), ['off', 's-inj'], ['repair', 'codec']],
  [['suspend', 'p-g'], ['kill', 'p-a'], ['kill', 'p-g'], ['delete', 'a'], ['delete', 'g'], ['off', 's-g']],
  [...pair('p-m1', 'p-m2'), ['delete', 'm1'], ['delete', 'm2'], ['off', 's-m']],
  [['kill', 'p-nv'], ['delete', 'nv'], ['delete', 'vbs'], ['delete', 'dat'], ['off', 's-nv']],
  [['offline'], ['off', 's-c'], ['off', 's-a'], ...pair('p-a', 'p-b'), ...killDelete(['p-c', 'c']), ['delete', 'a'], ['delete', 'b']],
  [['offline'], ['off', 's-job'], ['off', 's-boss'], ['off', 's-core'], ['suspend', 'p-boss'], ['kill', 'p-kid'], ['kill', 'p-boss'],
    ['kill', 'p-load'], ['delete', 'boss'], ['delete', 'kid'], ['delete', 'load'], ['unlock', 'core'], ['delete', 'core'], ['repair', 'codec']],
];

describe('hard stages', () => {
  it('has a solution for every chapter', () => {
    expect(HARD_SOLUTIONS).toHaveLength(HARD_STAGES.length);
  });

  it.each(HARD_STAGES.map((s, i) => [s.title, i]))('%s can be solved', (_title, i) => {
    expect(play(HARD_STAGES[i], HARD_SOLUTIONS[i]).outcome).toBe('cleared');
  });

  it('undoes a repair while the injector runs, and breaks if the part is deleted', () => {
    const stage = HARD_STAGES[0];
    expect(repair(stage, initialState(stage), 'codec').outcome).toBe('revived');
    expect(deleteFile(stage, initialState(stage), 'codec').outcome).toBe('destroyed');
    expect(repair(stage, initialState(stage), 'list').outcome).toBe('refused');
  });

  it('runs out of time after too many operations', () => {
    const stage = HARD_STAGES[4];
    let state = initialState(stage);
    for (let i = 0; i < (stage.limit ?? 0); i++) state = toggleNetwork(stage, state).state;
    expect(toggleNetwork(stage, state).outcome).toBe('destroyed');
  });

  it('cycles the name of a shape-shifter with each operation', () => {
    const stage = HARD_STAGES[2];
    const result = setSuspended(stage, initialState(stage), 'p-m1', true);
    expect(result.state.turns).toBe(1);
  });
});

describe('hard stage tightness', () => {
  it('needs the hidden guard to be put to sleep', () => {
    const stage = HARD_STAGES[1];
    expect(kill(stage, initialState(stage), 'p-g').outcome).toBe('revived');
  });

  it('can be finished in nine operations before dawn', () => {
    const stage = HARD_STAGES[4];
    const shortest = HARD_SOLUTIONS[4].filter(([op, id]) => !(op === 'off' && id === 's-a'));
    expect(shortest).toHaveLength(9);
    expect(play(stage, shortest).outcome).toBe('cleared');
  });
});
