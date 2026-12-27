import { describe, expect, it } from 'vitest';
import { buildCustom, customError, decodeCustom, encodeCustom, newCustom, newItem, type Custom } from '../src/virus/maker/custom';
import { deleteFile, initialState, kill, reboot, setSuspended, unlock } from '../src/virus/rules';

const trap = (): Custom => ({
  ...newCustom(5),
  title: '母の罠',
  items: [
    { ...newItem(1), name: 'nenga.exe', partner: 1, lock: '0412' },
    { ...newItem(2), name: 'koyomi.exe', autorun: 'none' },
    { ...newItem(3), name: 'care.bat', running: false, autorun: 'task', restores: 0 },
  ],
  notes: [{ name: 'メモ.txt', text: '母の誕生日は 0412' }],
  hints: '母の誕生日\n\n片方を眠らせる',
});

describe('hand-made puzzles', () => {
  it('can be solved the way the creator wired them', () => {
    const stage = buildCustom(trap());
    expect(stage.hints).toEqual(['母の誕生日', '片方を眠らせる']);
    let state = setSuspended(stage, initialState(stage), 'p-m0', true).state;
    state = kill(stage, state, 'p-m1').state;
    state = kill(stage, state, 'p-m0').state;
    expect(deleteFile(stage, state, 'm0').outcome).toBe('refused');
    state = unlock(stage, state, 'm0', '0412').state;
    for (const id of ['m0', 'm1']) state = deleteFile(stage, state, id).state;
    expect(reboot(stage, state).outcome).toBe('revived');
    state = deleteFile(stage, state, 'm2').state;
    expect(reboot(stage, state).outcome).toBe('cleared');
  });

  it('explains what is wrong with a design', () => {
    expect(customError(trap())).toBe('');
    expect(customError({ ...trap(), notes: [] })).toContain('0412');
    expect(customError({ ...trap(), items: [] })).toContain('1つ以上');
    expect(customError({ ...trap(), items: [newItem(1), newItem(1)] })).toContain('同じ場所');
  });

  it('round-trips through a URL code', () => {
    expect(decodeCustom(encodeCustom(trap()))).toEqual(trap());
    expect(decodeCustom('broken')).toBeNull();
  });
});
