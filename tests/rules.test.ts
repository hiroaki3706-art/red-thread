import { describe, expect, it } from 'vitest';
import {
  canRescue, comboScore, createRng, crossedOverdrive, dateKey, dateSeed, hazardAt, nightRank, overlaps, shuffled, withinBlast,
  stepFlight, throwVelocity,
} from '../src/logic/rules';

describe('combo', () => {
  it('raises the score with each chained kill and caps the bonus', () => {
    expect(comboScore(100, 0)).toBe(100);
    expect(comboScore(100, 6)).toBe(150);
    expect(comboScore(100, 500)).toBe(300);
  });
  it('detects crossing an overdrive step even when jumping by two', () => {
    expect(crossedOverdrive(7, 9)).toBe(true);
    expect(crossedOverdrive(8, 9)).toBe(false);
  });
});

describe('ranks and endings', () => {
  it('requires no mistakes for S', () => {
    expect(nightRank(0.9, 0)).toBe('S');
    expect(nightRank(0.9, 1)).toBe('A');
    expect(nightRank(0.1, 0)).toBe('C');
  });
  it('allows rescue only after meeting the eyes and never deleting them', () => {
    expect(canRescue(2, 0)).toBe(true);
    expect(canRescue(0, 0)).toBe(false);
    expect(canRescue(2, 1)).toBe(false);
  });
});

describe('throwing', () => {
  it('ignores slow releases and clamps wild ones', () => {
    expect(throwVelocity([{ x: 0, y: 0, t: 0 }, { x: 10, y: 0, t: 80 }], 80)).toBeNull();
    const fast = throwVelocity([{ x: 0, y: 0, t: 0 }, { x: 800, y: 0, t: 50 }], 50);
    expect(fast?.vx).toBeCloseTo(2600);
  });
  it('ignores movement from before the pointer paused', () => {
    expect(throwVelocity([{ x: 0, y: 0, t: 0 }, { x: 500, y: 0, t: 40 }], 600)).toBeNull();
  });
  it('bounces off walls, slows down and stops', () => {
    const body = { x: 90, y: 0, w: 20, h: 20, vx: 1000, vy: 0 };
    stepFlight(body, 0.05, 120, 120);
    expect(body.x).toBe(100);
    expect(body.vx).toBeLessThan(0);
    let frames = 0;
    while (stepFlight(body, 1 / 60, 120, 120)) frames++;
    expect(frames).toBeLessThan(600);
  });
  it('detects overlap', () => {
    expect(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
  });
});

describe('daily seed', () => {
  it('gives the same sequence for the same day', () => {
    const seed = dateSeed(dateKey(new Date(2026, 0, 5)));
    expect(seed).toBe(20260105);
    const a = shuffled([1, 2, 3, 4, 5], createRng(seed));
    expect(shuffled([1, 2, 3, 4, 5], createRng(seed))).toEqual(a);
  });
});

describe('night 6 hazards', () => {
  it('warns before each hazard and alternates the two kinds', () => {
    expect(hazardAt(0)).toEqual({ active: null, next: null });
    expect(hazardAt(3)).toEqual({ active: null, next: 'jam' });
    expect(hazardAt(5)).toEqual({ active: 'jam', next: null });
    expect(hazardAt(14)).toEqual({ active: 'mirror', next: null });
    expect(hazardAt(9)).toEqual({ active: null, next: null });
  });
});

describe('bomb blast', () => {
  it('reaches nearby windows only', () => {
    const bomb = { x: 0, y: 0, w: 100, h: 100 };
    expect(withinBlast(bomb, { x: 200, y: 0, w: 100, h: 100 })).toBe(true);
    expect(withinBlast(bomb, { x: 400, y: 0, w: 100, h: 100 })).toBe(false);
  });
});
