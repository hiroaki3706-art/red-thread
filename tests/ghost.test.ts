import { describe, expect, it } from 'vitest';
import { CHAPTERS, FULL_EDITION } from '../src/ghost/chapters';
import { best } from '../src/ghost/save';
import { act, grade, startSession, undo } from '../src/ghost/session';
import { reaction } from '../src/ghost/voice';

const first = CHAPTERS[0];

describe('ghost process', () => {
  it('ships only the first four chapters in the demo', () => {
    expect(FULL_EDITION).toBe(false);
    expect(CHAPTERS).toHaveLength(4);
  });

  it('clears the first chapter', () => {
    let session = startSession(first);
    for (const action of [
      { type: 'kill', id: 'p-fake' }, { type: 'delete', id: 'fake' }, { type: 'startup', id: 's-fake' }, { type: 'reboot' },
    ] as const) session = act(first, session, action).session;
    expect(session.status).toBe('cleared');
  });

  it('lets the player step back after breaking the PC, at the cost of a mistake', () => {
    const broken = act(first, startSession(first), { type: 'kill', id: 'p-explorer' }).session;
    expect(broken.status).toBe('destroyed');
    const restored = undo(broken);
    expect(restored.status).toBe('playing');
    expect(restored.state.procs['p-explorer']).toBe('running');
    expect(restored.mistakes).toBe(1);
  });

  it('keeps refused actions out of the undo history', () => {
    const { session } = act(first, startSession(first), { type: 'delete', id: 'fake' });
    expect(session.history).toHaveLength(0);
  });

  it('lets the virus taunt when it comes back', () => {
    const { result } = act(first, startSession(first), { type: 'reboot' });
    expect(reaction(first, { type: 'reboot' }, result)).toBe(first.taunt);
  });

  it('grades by hints and mistakes, and keeps the best grade', () => {
    expect([grade(0, 0), grade(1, 0), grade(2, 1), grade(3, 0)]).toEqual(['S', 'A', 'B', 'C']);
    expect(best('S', 'B')).toBe('S');
    expect(best(undefined, 'C')).toBe('C');
  });
});
