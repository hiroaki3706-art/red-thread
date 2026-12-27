import { describe, expect, it } from 'vitest';
import { createRng } from '../src/logic/rules';
import { buy, normalize } from '../src/virus/base/profile';
import { ATTACKS, type AttackId } from '../src/virus/battle/cards';
import { MATCH_SECONDS, createCpu, createFighter, judge, playCard, tickCpu, tickFighter } from '../src/virus/battle/engine';
import { inject, isCleaned } from '../src/virus/battle/inject';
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

describe('battle', () => {
  it('can inject every attack repeatedly without clashing, and clean it up', () => {
    let stage = generate(5, 'x', { parts: [] }).stage;
    let state = initialState(stage);
    const cards = Object.keys(ATTACKS) as AttackId[];
    const random = createRng(9);
    [...cards, ...cards].forEach((card, seq) => ({ stage, state } = inject(stage, state, card, seq, random)));
    expect(new Set(stage.procs.map((p) => p.pid)).size).toBe(stage.procs.length);
    expect(new Set(stage.files.map((f) => f.id)).size).toBe(stage.files.length);
    expect(isCleaned(stage, state, 0)).toBe(false);
    // 見張り合いは、全部眠らせてから終了すれば安全
    for (const p of stage.procs.filter((x) => x.id.startsWith('t'))) state = setSuspended(stage, state, p.id, true).state;
    const malware = stage.procs.filter((x) => x.id.startsWith('t'));
    for (const p of [...malware].sort((a, b) => Number(Boolean(a.deadman)) - Number(Boolean(b.deadman)))) state = kill(stage, state, p.id).state;
    for (const f of stage.files.filter((x) => x.kind === 'malware')) state = deleteFile(stage, state, f.id).state;
    for (let seq = 0; seq < cards.length * 2; seq++) expect(isCleaned(stage, state, seq), `threat ${seq}`).toBe(true);
  });

  it('spends energy, cycles cards and drains hp', () => {
    const f = createFighter(profile.levels, createRng(1));
    const rich = { ...f, energy: 10 };
    const played = playCard(rich, 0);
    expect(played?.fighter.hand).toHaveLength(4);
    expect(played?.fighter.energy).toBeLessThan(10);
    expect(playCard({ ...f, energy: 0 }, 0)).toBeNull();
    expect(tickFighter(f, ['ransom'], 10).hp).toBeLessThan(tickFighter(f, ['lone'], 10).hp);
  });

  it('judges by remaining hp ratio', () => {
    expect(judge({ hp: 50, maxHp: 100 }, { hp: 50, maxHp: 100 }, 1)).toBeNull();
    expect(judge({ hp: 0, maxHp: 100 }, { hp: 5, maxHp: 100 }, 1)).toBe('lose');
    expect(judge({ hp: 80, maxHp: 130 }, { hp: 50, maxHp: 100 }, MATCH_SECONDS)).toBe('win');
  });

  it('has a CPU that attacks', () => {
    let cpu = createCpu();
    let attacks = 0;
    for (let i = 0; i < 60; i++) {
      const next = tickCpu(cpu, 1, 1, createRng(i));
      cpu = next.cpu;
      if (next.attack) attacks++;
    }
    expect(attacks).toBeGreaterThan(1);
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
