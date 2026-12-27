import { describe, expect, it } from 'vitest';
import { act, puzzleOf, type Action, type Battle } from '../src/fortress/game/battle';
import { PERK_IDS, STAGES, advance, freshProgress, haulOf, offerOf, replayRun, ruleOf, stageBattle, type StageLog } from '../src/fortress/game/operation';
import { apply, isCommand, newPlayer, operationSeed } from '../src/fortress/game/rules';

/** 正しい読み解きで、開いている入口から入ってファイルサーバーを持ち出す */
function breach(b: Battle): Action[] {
  const done: Action[] = [];
  const go = (type: Action['type'], host: Action['host']) => {
    const action: Action = { type, host, choice: puzzleOf(b, { type, host })?.answer };
    if (!act(b, action).error) done.push(action);
  };
  if (b.defense.controls.mailfilter <= 1) {
    go('phish', 'pc');
    go('privesc', 'pc');
    go('creds', 'pc');
  } else {
    go('scan', 'web');
    go('exploit', 'web');
    go('privesc', 'web');
    go('creds', 'web');
  }
  go('scan', 'file');
  go('login', 'file');
  go('exfil', 'file');
  return done;
}

/** 最初の候補を取りながら、全社を攻める */
function clearAll(seed: number): { stages: StageLog[]; progress: ReturnType<typeof freshProgress> } {
  const stages: StageLog[] = [];
  let progress = freshProgress();
  while (progress.cleared < STAGES && !progress.failed) {
    const perk = offerOf(seed, progress.cleared, progress.perks)[0];
    const battle = stageBattle(seed, progress.cleared, [...progress.perks, perk], progress.heat, 1);
    stages.push({ perk, actions: breach(battle) });
    progress = advance(seed, progress, perk, battle);
  }
  return { stages, progress };
}

describe('連続潜入', () => {
  it('どの番号でも、1社目は能力なしの手順で抜けられる', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const battle = stageBattle(seed, 0, [], 0, 1);
      breach(battle);
      expect(haulOf(battle, 0, 'calm', []), `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('奥の社にも、ほとんどの場合は道が残る', () => {
    let cleared = 0;
    let total = 0;
    for (let seed = 1; seed <= 100; seed++) {
      for (let stage = 1; stage < STAGES; stage++) {
        const battle = stageBattle(seed, stage, [], 0, 1);
        breach(battle);
        total++;
        if (haulOf(battle, stage, ruleOf(seed, stage), [])) cleared++;
      }
    }
    expect(cleared / total).toBeGreaterThan(0.85);
  });

  it('記録を計算し直すと、同じ結果になる', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { stages, progress } = clearAll(seed);
      expect(replayRun(seed, 1, stages)).toEqual(progress);
    }
  });

  it('2社目からの特殊ルールは、重ならない', () => {
    const rules = [1, 2, 3, 4].map((stage) => ruleOf(5, stage));
    expect(new Set(rules).size).toBe(4);
    expect(ruleOf(5, 0)).toBe('calm');
  });

  it('候補にない能力は認めない', () => {
    const offered = offerOf(3, 0, []);
    const other = PERK_IDS.find((p) => !offered.includes(p))!;
    expect(replayRun(3, 1, [{ perk: other, actions: [] }])).toBeNull();
  });

  it('何も持ち出さずに終えると、全部失う', () => {
    const { stages } = clearAll(1);
    const first = stages[0];
    const second = { perk: offerOf(1, 1, [first.perk])[0], actions: [] };
    expect(replayRun(1, 1, [first, second])).toMatchObject({ failed: true, unbanked: 0, cleared: 1 });
  });

  it('報酬は1回の挑戦で1度だけ、1日3回まで', () => {
    let p = newPlayer('p', 'name', 0);
    const gains: number[] = [];
    for (let i = 0; i < 4; i++) {
      p = apply(p, { type: 'op-start' }, 0).player;
      const seed = operationSeed(p);
      const perk = offerOf(seed, 0, [])[0];
      const battle = stageBattle(seed, 0, [perk], 0, 1);
      const command = { type: 'op-end' as const, stages: [{ perk, actions: breach(battle) }] };
      expect(isCommand(command)).toBe(true);
      const before = p.coins;
      p = apply(p, command, 0).player;
      gains.push(p.coins - before);
      expect(apply(p, command, 0).error).not.toBe('');
    }
    expect(gains.slice(0, 3).every((g) => g > 0)).toBe(true);
    expect(gains[3]).toBe(0);
    expect(p.operation.bestDepth).toBe(1);
  });
});
