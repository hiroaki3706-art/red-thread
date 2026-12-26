import { TOTAL_CASES } from '../constants';
import { ACHIEVEMENTS } from '../data';
import { todayDateStr } from '../rng';
import { state } from '../state';
import { loadRun } from '../storage';
import { escapeHtml } from '../ui/html';

export function titleHtml(): string {
  const saved = loadRun();
  const { meta } = state;
  const dailyDone = meta.dailyClearedDates.includes(todayDateStr());
  const resumeLabel = saved
    ? saved.mode === 'daily'
      ? '本日の特別事件'
      : `事件 ${saved.caseNum}/${TOTAL_CASES}`
    : '';

  return `<div class="title-wrap">
    <div class="title-card">
      <div class="pin-hero">📌</div>
      <div class="kicker">周回型・論理推理ゲーム</div>
      <h1>RED THREAD</h1>
      <p class="subtitle">矛盾を繋ぐ、捜査ボード推理</p>
      <p class="lead">
        毎回組み替わる${TOTAL_CASES}つの殺人事件。<br>
        証言や偽造証拠に潜む<strong>「矛盾」</strong>を赤い糸で結び、真犯人を暴け。
      </p>
      <div class="seed-row">
        <label for="seedInput">事件番号（空欄ならおまかせ）</label>
        <input id="seedInput" type="text" placeholder="例: 12345" value="${escapeHtml(state.seedInput)}" maxlength="16" />
      </div>
      <div class="title-actions">
        ${saved ? `<button class="btn-primary big" data-act="resume">▶ 捜査を再開（${resumeLabel}）</button>` : ''}
        <button class="${saved ? 'btn-secondary' : 'btn-primary'} big" data-act="newrun">🔍 新しい捜査を開始</button>
        <button class="btn-daily big" data-act="daily">📅 本日の特別事件 ${dailyDone ? '（解決済 ✅）' : ''}</button>
      </div>
      <div class="meta-strip">
        <span>解決事件 <b>${meta.totalSolved}</b>件</span>
        <span>完全制覇 <b>${meta.wins}</b>回</span>
        <span>ハイスコア <b>${meta.bestScore}</b></span>
      </div>
      <div class="title-sub-actions">
        <button class="btn-ghost small" data-act="openach">🏆 実績 (${meta.achievements.length}/${Object.keys(ACHIEVEMENTS).length})</button>
        <button class="btn-ghost small" data-act="help">❓ 遊び方</button>
      </div>
    </div>
  </div>`;
}
