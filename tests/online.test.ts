import { describe, expect, it } from 'vitest';
import { generate } from '../src/virus/daily/generate';
import { describeStep, verify } from '../src/virus/daily/help';
import { CODE_LENGTH, makeCode, normalizeCode, parseMessage, progress } from '../src/virus/online/match';
import { initialState } from '../src/virus/rules';

describe('online messages', () => {
  it('accepts well-formed messages only', () => {
    expect(parseMessage({ t: 'request', name: 'kill', id: 'p-r' })).not.toBeNull();
    expect(parseMessage({ t: 'start', kind: 'versus', seed: 1, guestRole: null })).not.toBeNull();
    for (const bad of [null, 'kill', {}, { t: 'apply', name: 'format', id: '' }, { t: 'chat', text: 'a'.repeat(999) },
      { t: 'progress', done: 'x', total: 1, turns: 1, broke: false }]) {
      expect(parseMessage(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('makes and normalizes room codes', () => {
    const code = makeCode(() => 0.5);
    expect(code).toHaveLength(CODE_LENGTH);
    expect(normalizeCode(` ${code.toLowerCase()} `)).toBe(code);
  });
});

describe('daily help', () => {
  const { stage, solution } = generate(20261227, 'test');

  it('matches the list check with the real answer', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const puzzle = generate(seed, 'test').stage;
      for (const f of puzzle.files.filter((x) => x.kind !== 'data')) {
        const expected = f.kind === 'malware' ? 'unlisted' : f.kind === 'infected' ? 'mismatch' : 'listed';
        expect(verify(puzzle, f.id), `seed ${seed} ${f.name}`).toBe(expected);
      }
    }
  });

  it('describes every step without missing names', () => {
    for (const step of solution) expect(describeStep(stage, step)).not.toContain('undefined');
  });

  it('counts progress from zero', () => {
    const p = progress(stage, initialState(stage));
    expect(p.done).toBe(0);
    expect(p.total).toBeGreaterThan(0);
  });
});
