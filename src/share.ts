import { TOTAL_CASES } from './constants';
import type { RunState } from './types';

export function buildShareText(run: RunState): string {
  const c = run.currentCase;
  if (run.mode === 'daily') {
    const solved = c.contradictions.filter((p) => p.solved).length;
    const total = c.contradictions.length;
    return [
      `🔴 RED THREAD — 本日の特別事件 (${c.dailyDate})`,
      `${run.solvedCases > 0 ? '事件解決！' : '迷宮入り…'} スコア: ${run.score} / 残りターン: ${c.turnsLeft}`,
      `暴いた矛盾: ${'🔴'.repeat(solved)}${'⚪'.repeat(total - solved)} (${solved}/${total})`,
      `誤リンク: ${c.wrongLinksThisCase}回`,
      '#REDTHREAD',
    ].join('\n');
  }
  return [
    '🔴 RED THREAD — 捜査報告',
    `解決: ${run.solvedCases}/${TOTAL_CASES}事件 (完璧な推理 ${run.perfectCases}件)`,
    `スコア: ${run.score} / 誤リンク: ${run.totalWrongLinks}回`,
    `事件番号: ${run.seed}`,
    '#REDTHREAD',
  ].join('\n');
}
