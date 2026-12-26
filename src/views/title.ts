import { TOTAL_CASES } from '../constants';
import { ACHIEVEMENTS } from '../data';
import { t } from '../i18n';
import { dailyStreak } from '../logic/streak';
import { todayDateStr } from '../rng';
import { state } from '../state';
import { loadRun } from '../storage';
import { escapeHtml } from '../ui/html';
import { supportHtml } from './common';

export function titleHtml(): string {
  const saved = loadRun();
  const { meta } = state;
  const dailyDone = meta.dailyClearedDates.includes(todayDateStr());
  const streak = dailyStreak(meta.dailyClearedDates);
  const challenge = state.challengeSeed;
  const resumeLabel = saved
    ? saved.mode === 'daily'
      ? t(`特別事件 ${saved.currentCase.dailyDate}`, `Daily ${saved.currentCase.dailyDate}`)
      : t(`事件 ${saved.caseNum}/${TOTAL_CASES}`, `Case ${saved.caseNum}/${TOTAL_CASES}`)
    : '';

  return `<div class="title-wrap">
    <div class="title-card">
      <button class="btn-ghost small lang-btn" data-act="lang" lang="${t('en', 'ja')}">${t('English', '日本語')}</button>
      <div class="pin-hero">📌</div>
      <div class="kicker">${t('周回型・論理推理ゲーム', 'A ROGUELITE DEDUCTION GAME')}</div>
      <h1>RED THREAD</h1>
      <p class="subtitle">${t('矛盾を繋ぐ、捜査ボード推理', 'Pin the lies. Catch the killer.')}</p>
      <p class="lead">${t(
        `毎回組み替わる${TOTAL_CASES}つの殺人事件。<br><strong>「矛盾」</strong>を赤い糸で結んで犯人を暴き、裏で操る黒幕に迫れ。`,
        `${TOTAL_CASES} murders, reshuffled every run.<br>Tie <strong>contradictions</strong> with red thread, force confessions, and unmask who is behind it all.`,
      )}</p>
      ${challenge !== null ? `<p class="challenge" role="status">${t(`✉️ 挑戦状が届いています。事件番号 <b>${challenge}</b> を入力済みです。<br>「新しい捜査を開始」で同じ事件に挑戦できます。`, `✉️ You have been challenged! Case number <b>${challenge}</b> is filled in.<br>Press "New investigation" to play the same cases.`)}</p>` : ''}
      <div class="seed-row">
        <label for="seedInput">${t('事件番号（空欄ならおまかせ）', 'Case number (blank for random)')}</label>
        <input id="seedInput" type="text" placeholder="${t('例', 'e.g.')}: 12345" value="${escapeHtml(state.seedInput)}" maxlength="16" />
      </div>
      <div class="title-actions">
        ${saved ? `<button class="btn-primary big" data-act="resume">▶ ${t('捜査を再開', 'Continue')}（${resumeLabel}）</button>` : ''}
        <button class="${saved ? 'btn-secondary' : 'btn-primary'} big" data-act="newrun">🔍 ${t('新しい捜査を開始', 'New investigation')}</button>
        <button class="btn-daily big" data-act="daily">📅 ${t('本日の特別事件', "Today's case")} ${dailyDone ? t('（解決済 ✅）', '(solved ✅)') : ''}</button>
      </div>
      ${streak > 0 ? `<p class="streak">${t(`🔥 特別事件を<b>${streak}日連続</b>で解決中`, `🔥 Daily streak: <b>${streak}</b>`)}${dailyDone ? t('。明日も新しい事件が届きます', ' — a new case arrives tomorrow') : t('。今日解くと記録が伸びます', " — solve today's to extend it")}</p>` : ''}
      <div class="meta-strip">
        <span>${t('解決事件', 'Solved')} <b>${meta.totalSolved}</b></span>
        <span>${t('完全制覇', 'Full clears')} <b>${meta.wins}</b></span>
        <span>${t('ハイスコア', 'Best score')} <b>${meta.bestScore}</b></span>
      </div>
      <div class="title-sub-actions">
        <button class="btn-ghost small" data-act="openarchive">🗂️ ${t('過去の特別事件', 'Past cases')}</button>
        <button class="btn-ghost small" data-act="openach">🏆 ${t('実績', 'Achievements')} (${meta.achievements.length}/${Object.keys(ACHIEVEMENTS).length})</button>
        <button class="btn-ghost small" data-act="help">❓ ${t('遊び方', 'How to play')}</button>
      </div>
      ${supportHtml()}
    </div>
  </div>`;
}
