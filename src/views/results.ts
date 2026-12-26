import { TOTAL_CASES } from '../constants';
import { PERKS } from '../data';
import type { RunState } from '../types';

export function caseClearHtml(run: RunState): string {
  const info = run.lastCleared;
  if (!info) return '';
  return `<div class="center-panel">
    <div class="stamp-big">事件解決</div>
    <h2>事件 ${info.caseNum} を解決！</h2>
    <p>真犯人 <b>${info.culprit.name}（${info.culprit.role}）</b> を逮捕した。</p>
    <div class="score-breakdown">
      <div>獲得スコア <b>+${info.scoreGained}</b></div>
      <div>うち残りターンボーナス <b>+${info.turnsBonus}</b></div>
      ${info.perfect ? '<div class="perfect-tag">✨ 完璧な推理！</div>' : ''}
    </div>
    <button class="btn-primary big" data-act="todraft">次の事件へ — 捜査ツールを選ぶ ▶</button>
  </div>`;
}

export function perkDraftHtml(run: RunState): string {
  const cards = run.draftOptions
    .map((id) => {
      const p = PERKS[id];
      return `<button class="draft-card" data-act="pickperk" data-perk="${id}">
        <div class="draft-icon">${p.icon}</div>
        <div class="draft-kind">${p.kind === 'active' ? 'ボタンで使う' : '常に効果'}</div>
        <h3>${p.name}</h3>
        <p>${p.desc}</p>
      </button>`;
    })
    .join('');
  return `<div class="center-panel wide">
    <h2>🧰 捜査ツールを1つ選んでください</h2>
    <p class="modal-sub">次の事件から使えます。</p>
    <div class="draft-grid">${cards}</div>
  </div>`;
}

export function runEndHtml(run: RunState): string {
  const isDaily = run.mode === 'daily';
  const goal = isDaily ? 1 : TOTAL_CASES;
  const won = run.credibility > 0 && run.solvedCases >= goal;
  const c = run.currentCase;
  const culprit = c.suspects.find((s) => s.isCulprit);

  return `<div class="center-panel ${won ? 'win-panel' : 'lose-panel'}">
    <div class="pin-hero">${won ? '🏆' : '📁'}</div>
    <h2>${won ? (isDaily ? '本日の特別事件・解決！' : `全${TOTAL_CASES}事件・完全解決！`) : '捜査打ち切り…'}</h2>
    <p>${won ? '張り巡らされた嘘の糸を、すべて断ち切った。' : '信頼を失い、事件は迷宮入りとなった。'}</p>
    ${
      !won && culprit
        ? `<div class="truth-reveal">
            <h3>真実の記録</h3>
            <p>真犯人：<b>${culprit.name}（${culprit.role}）</b></p>
            <ul>${c.contradictions.map((p) => `<li><b>${p.title}</b>：${p.explanation}</li>`).join('')}</ul>
          </div>`
        : ''
    }
    <div class="score-breakdown">
      <div>最終スコア <b>${run.score}</b></div>
      <div>解決事件数 <b>${run.solvedCases}/${goal}</b></div>
      <div>事件番号 <b>${run.seed}</b></div>
    </div>
    <div class="title-actions">
      <button class="btn-daily big" data-act="share">📋 結果をコピー</button>
      <button class="btn-primary big" data-act="retryseed">同じ事件でもう一度</button>
      <button class="btn-secondary big" data-act="totitle">タイトルへ戻る</button>
    </div>
  </div>`;
}
