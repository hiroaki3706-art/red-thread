import { PLAY_URL, SEED_PARAM, TOTAL_CASES } from './constants';
import { t } from './i18n';
import { dailyStreak } from './logic/streak';
import type { RunState } from './types';

export function challengeUrl(seed: number): string {
  const url = new URL(PLAY_URL);
  url.searchParams.set(SEED_PARAM, String(seed));
  return url.toString();
}

/** 挑戦状リンクの事件番号。正しくない値は無視する */
export function parseChallenge(search: string): number | null {
  const raw = new URLSearchParams(search).get(SEED_PARAM) ?? '';
  return /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : null;
}

export function buildShareText(run: RunState, clearedDates: readonly string[] = []): string {
  const c = run.currentCase;
  if (run.mode === 'daily') {
    const streak = dailyStreak(clearedDates);
    const solved = c.contradictions.filter((p) => p.solved).length;
    const total = c.contradictions.length;
    return [
      t(`🔴 RED THREAD — 特別事件 (${c.dailyDate})`, `🔴 RED THREAD — Daily case (${c.dailyDate})`),
      `${run.solvedCases > 0 ? `${t('事件解決！', 'Solved!')} ${t('ランク', 'Rank')} ${run.ranks?.join('') ?? ''}` : t('迷宮入り…', 'Cold case…')} / ${t('スコア', 'Score')}: ${run.score}`,
      `${t('暴いた矛盾', 'Lies exposed')}: ${'🔴'.repeat(solved)}${'⚪'.repeat(total - solved)} (${solved}/${total})`,
      t(`誤リンク: ${c.wrongLinksThisCase}回`, `Wrong links: ${c.wrongLinksThisCase}`),
      ...(streak >= 2 ? [t(`🔥 ${streak}日連続で解決中`, `🔥 ${streak}-day streak`)] : []),
      '#REDTHREAD',
      PLAY_URL,
    ].join('\n');
  }
  return [
    t('🔴 RED THREAD — 捜査報告', '🔴 RED THREAD — Case report'),
    t(`解決: ${run.solvedCases}/${TOTAL_CASES}事件 ${run.ranks?.join('') ?? ''}`, `Solved: ${run.solvedCases}/${TOTAL_CASES} ${run.ranks?.join('') ?? ''}`),
    t(`スコア: ${run.score} / 誤リンク: ${run.totalWrongLinks}回`, `Score: ${run.score} / Wrong links: ${run.totalWrongLinks}`),
    t(`同じ事件に挑戦する（事件番号 ${run.seed}）`, `Play the same cases (No. ${run.seed})`),
    '#REDTHREAD',
    challengeUrl(run.seed),
  ].join('\n');
}

export function xPostUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}
