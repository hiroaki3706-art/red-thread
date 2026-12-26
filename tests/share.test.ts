import { describe, expect, it, vi } from 'vitest';
import { caseRank } from '../src/logic/rank';
import { createRun } from '../src/logic/game';
import { dailyStreak } from '../src/logic/streak';
import { buildShareText, challengeUrl, parseChallenge } from '../src/share';

describe('挑戦状リンク', () => {
  it('共有文のリンクから同じ事件番号を読み戻せる', () => {
    const run = createRun(123);
    expect(buildShareText(run)).toContain(challengeUrl(123));
    expect(parseChallenge(new URL(challengeUrl(123)).search)).toBe(123);
  });

  it('不正な値は無視する', () => {
    for (const bad of ['', '?seed=', '?seed=0', '?seed=abc', '?seed=1234567', '?seed=<b>']) {
      expect(parseChallenge(bad)).toBeNull();
    }
  });
});

describe('連続解決日数', () => {
  it('月と年をまたいで数え、今日が未解決でも昨日までを保つ', () => {
    const dates = ['2025-12-31', '2026-01-01', '2025-12-30'];
    expect(dailyStreak(dates, '2026-01-01')).toBe(3);
    expect(dailyStreak(dates, '2026-01-02')).toBe(3);
    expect(dailyStreak(dates, '2026-01-03')).toBe(0);
  });
});

describe('英語版', () => {
  it('事件にも共有文にも日本語が残らず、同じ番号なら同じ犯人になる', async () => {
    const japanese = /[\u3040-\u30ff\u4e00-\u9fff]/;
    const ja = createRun(777);
    vi.resetModules();
    vi.stubGlobal('window', {});
    vi.stubGlobal('location', { search: '?lang=en' });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    const { generateCase } = await import('../src/caseGen');
    const { buildShareText: shareEn } = await import('../src/share');
    for (let seed = 1; seed <= 500; seed++) {
      for (const n of [1, 3, 5]) {
        const c = generateCase(n, seed, ['backup']);
        const text = JSON.stringify(c).replace(/[（）]/g, '');
        expect(text).not.toMatch(japanese);
      }
    }
    const en = generateCase(1, 777, []);
    expect(en.suspects.map((s) => s.isCulprit)).toEqual(ja.currentCase.suspects.map((s) => s.isCulprit));
    expect(shareEn({ ...ja, currentCase: en })).not.toMatch(japanese);
    vi.unstubAllGlobals();
  });
});

describe('ランク', () => {
  it('決め手を暴かなければC、全部ミスなく解けばS', () => {
    const c = createRun(123).currentCase;
    expect(caseRank(c)).toBe('C');
    c.contradictions.forEach((p) => (p.solved = true));
    expect(caseRank(c)).toBe('S');
    c.wrongLinksThisCase = 2;
    expect(caseRank(c)).toBe('B');
  });
});
