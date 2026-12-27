import { describe, expect, it } from 'vitest';
import { buy, normalize } from '../src/virus/base/profile';
import { generate } from '../src/virus/daily/generate';
import { MAX_COPIES, advance, applyEvent, documents } from '../src/virus/live/behaviors';
import { decodeDesign, encodeDesign, type Design } from '../src/virus/maker/code';
import { deleteFile, initialState, kill, setSuspended } from '../src/virus/rules';

const profile = normalize({});

describe('viruses that act on their own', () => {
  const base = generate(1, 'x', { parts: ['lone'] }).stage;
  const withBehavior = (behavior: 'ransom' | 'worm') => ({
    ...base, procs: base.procs.map((p) => (p.id === 'p-lone' ? { ...p, behavior } : p)),
  });

  it('encrypts documents until the game is lost, but not while suspended', () => {
    const stage = withBehavior('ransom');
    let state = initialState(stage);
    let destroyed = false;
    let timers = {};
    const asleep = setSuspended(stage, state, 'p-lone', true).state;
    expect(advance(stage, asleep, {}, 999).events).toHaveLength(0);
    for (let i = 0; i < 600 && !destroyed; i++) {
      const step = advance(stage, state, timers, 1);
      timers = step.timers;
      step.events.forEach((e) => {
        const result = applyEvent(stage, state, e);
        state = result.state;
        destroyed = result.destroyed;
      });
    }
    expect(destroyed).toBe(true);
    expect(state.encrypted).toBe(documents(stage).length);
  });

  it('spreads a limited number of copies that can be removed', () => {
    let stage = withBehavior('worm');
    let state = initialState(stage);
    for (let i = 0; i < 5; i++) ({ stage, state } = applyEvent(stage, state, { name: 'spread', id: 'p-lone' }));
    const copies = stage.procs.filter((p) => p.id.includes('-copy'));
    expect(copies).toHaveLength(MAX_COPIES);
    for (const copy of copies) {
      state = kill(stage, state, copy.id).state;
      expect(deleteFile(stage, state, copy.fileId).outcome).toBe('ok');
    }
  });
});

describe('maker and base', () => {
  const design: Design = { parts: ['pair', 'fetch'], decoys: 2, seed: 7, title: '深夜の罠', greeting: 'どうぞ', live: true };

  it('round-trips a design and rejects broken codes', () => {
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
    expect(decodeDesign('not-a-code')).toBeNull();
    expect(decodeDesign(encodeDesign({ ...design, parts: ['pair', 'pair'] }))).toBeNull();
  });

  it('buys upgrades only with enough coins', () => {
    expect(buy(profile, 'power')).toEqual(profile);
    expect(buy({ ...profile, coins: 150 }, 'power')).toMatchObject({ coins: 50, levels: { power: 1 } });
  });
});
