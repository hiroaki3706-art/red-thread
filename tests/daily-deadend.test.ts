// 遊ぶ人がどんな順で触っても、システム破損でない限り、そこから解けることを確かめる。
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/logic/rules';
import { generate } from '../src/virus/daily/generate';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup } from '../src/virus/rules';
import type { Stage, State } from '../src/virus/types';

function randomPlay(stage: Stage, random: () => number): State {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  let state = initialState(stage);
  for (let i = 0; i < 60; i++) {
    const proc = pick(stage.procs);
    const result = pick([
      () => kill(stage, state, proc.id),
      () => setSuspended(stage, state, proc.id, random() < 0.7),
      () => deleteFile(stage, state, pick(stage.files).id),
      () => repair(stage, state, pick(stage.files).id),
      () => toggleStartup(stage, state, pick(stage.startups).id),
      () => toggleNetwork(stage, state),
      () => reboot(stage, state),
    ])();
    if (result.outcome !== 'destroyed' && result.outcome !== 'cleared') state = result.state;
  }
  return state;
}

describe('daily puzzles never dead-end', () => {
  it('can still be cleared after random play', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { stage, solution } = generate(seed, 'test');
      let state = randomPlay(stage, createRng(seed * 7));
      for (const [op, id = ''] of solution) {
        const result = op === 'kill' ? kill(stage, state, id)
          : op === 'delete' ? deleteFile(stage, state, id)
            : op === 'repair' ? repair(stage, state, id)
              : op === 'suspend' ? setSuspended(stage, state, id, true)
                : op === 'offline' ? (state.online ? toggleNetwork(stage, state) : null)
                  : state.disabled.includes(id) ? null : toggleStartup(stage, state, id);
        if (!result) continue;
        expect(result.outcome, `seed ${seed} ${op} ${id}: ${result.message}`).not.toBe('destroyed');
        state = result.state;
      }
      // 遊ぶうちに止めた正規の自動起動は戻す
      for (const s of stage.startups) {
        const malware = stage.files.find((f) => f.id === s.fileId)?.kind === 'malware';
        if (!malware && state.disabled.includes(s.id)) state = toggleStartup(stage, state, s.id).state;
      }
      expect(reboot(stage, state).outcome, `seed ${seed}`).toBe('cleared');
    }
  });
});
