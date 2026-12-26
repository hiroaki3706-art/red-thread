import { TOTAL_CASES } from '../constants';
import { PERKS } from '../data';
import { t } from '../i18n';
import { buildShareText, xPostUrl } from '../share';
import { state } from '../state';
import type { ClearedInfo, RunState } from '../types';
import { supportHtml } from './common';
import { mastermindOf } from '../logic/mastermind';
import { cluesHtml } from './mastermind';

const RANK_COMMENT = {
  S: t('全ての糸を一度も誤らず結んだ。完璧だ。', 'Every thread tied without a single mistake. Flawless.'),
  A: t('決め手を押さえた、見事な捜査。', 'You nailed the fatal lie. Superb work.'),
  B: t('遠回りしたが、決め手には辿り着いた。', 'A winding road, but you found the proof.'),
  C: t('決定的な証拠がないまま逮捕した。', 'An arrest without decisive proof.'),
};

function verdictHtml(info: ClearedInfo): string {
  const rank = info.rank
    ? `<div class="rank-badge rank-${info.rank}">${info.rank}</div><p class="modal-sub">${RANK_COMMENT[info.rank]}</p>`
    : '';
  if (info.confession === undefined) return rank;
  const confession = info.confession
    ? `<blockquote class="confession-quote"><b>${info.culprit.name}</b>${info.confession}</blockquote>`
    : `<p class="confession-quote silent">${t('犯人は黙秘している…。決め手の矛盾を暴けば、自白を引き出せます。', 'The culprit stays silent… Expose the fatal lie to force a confession.')}</p>`;
  return rank + confession;
}

function mastermindResultHtml(run: RunState): string {
  if (run.mastermindCaught === undefined) {
    return `<p class="confession-quote silent">${t('黒幕は闇に消えた。自白を引き出すと手がかりが手に入ります。', 'The mastermind slipped away. Force confessions to gather clues.')}</p>`;
  }
  const boss = mastermindOf(run.seed);
  return run.mastermindCaught
    ? `<p class="confession-quote"><b>${t('黒幕', 'Mastermind')}: ${boss.name}</b>${t('「…よく辿り着いたね。赤い糸を握っていたのは、この私だ。」', '"…So you found me. Yes, I was the one holding the threads."')}</p>`
    : `<p class="confession-quote silent">${t(`人違いだった。本当の黒幕は${boss.name}。今も笑っている。`, `Wrong person. The real mastermind, ${boss.name}, is still smiling.`)}</p>`;
}

export function caseClearHtml(run: RunState): string {
  const info = run.lastCleared;
  if (!info) return '';
  return `<div class="center-panel">
    <div class="stamp-big">${t('事件解決', 'CASE CLOSED')}</div>
    <h2>${t(`事件 ${info.caseNum} を解決！`, `Case ${info.caseNum} solved!`)}</h2>
    <p>${t('真犯人', 'Culprit')}: <b>${info.culprit.name}（${info.culprit.role}）</b></p>
    ${verdictHtml(info)}
    ${cluesHtml(run)}
    <div class="score-breakdown">
      <div>${t('獲得スコア', 'Score')} <b>+${info.scoreGained}</b></div>
      <div>${t('うち残りターンボーナス', 'incl. turn bonus')} <b>+${info.turnsBonus}</b></div>
      ${info.perfect ? `<div class="perfect-tag">✨ ${t('完璧な推理！', 'Perfect deduction!')}</div>` : ''}
    </div>
    <button class="btn-primary big" data-act="todraft">${t('次の事件へ — 捜査ツールを選ぶ', 'Next case — pick a tool')} ▶</button>
  </div>`;
}

export function perkDraftHtml(run: RunState): string {
  const cards = run.draftOptions
    .map((id) => {
      const p = PERKS[id];
      return `<button class="draft-card" data-act="pickperk" data-perk="${id}">
        <div class="draft-icon">${p.icon}</div>
        <div class="draft-kind">${p.kind === 'active' ? t('ボタンで使う', 'Active') : t('常に効果', 'Passive')}</div>
        <h3>${p.name}</h3>
        <p>${p.desc}</p>
      </button>`;
    })
    .join('');
  return `<div class="center-panel wide">
    <h2>🧰 ${t('捜査ツールを1つ選んでください', 'Choose one investigation tool')}</h2>
    <p class="modal-sub">${t('次の事件から使えます。', 'Available from the next case.')}</p>
    <div class="draft-grid">${cards}</div>
  </div>`;
}

export function runEndHtml(run: RunState): string {
  const isDaily = run.mode === 'daily';
  const goal = isDaily ? 1 : TOTAL_CASES;
  const won = run.credibility > 0 && run.solvedCases >= goal;
  const c = run.currentCase;
  const culprit = c.suspects.find((s) => s.isCulprit);
  const allSolved = c.contradictions.every((p) => p.solved);
  const winTitle = isDaily
    ? t('特別事件・解決！', 'Daily case solved!')
    : t(`全${TOTAL_CASES}事件・完全解決！`, `All ${TOTAL_CASES} cases solved!`);
  const winText = allSolved
    ? t('張り巡らされた嘘の糸を、すべて断ち切った。', 'You cut every thread of lies.')
    : t('真犯人を逮捕した。だが、まだ解けていない糸が残っている…。', 'The culprit is caught, but some threads remain untied…');

  return `<div class="center-panel ${won ? 'win-panel' : 'lose-panel'}">
    <div class="pin-hero">${won ? '🏆' : '📁'}</div>
    <h2>${won ? winTitle : t('捜査打ち切り…', 'Investigation closed…')}</h2>
    <p>${won ? winText : t('信頼を失い、事件は迷宮入りとなった。', 'You lost all trust. The case goes cold.')}</p>
    ${won && run.lastCleared ? verdictHtml(run.lastCleared) : ''}
    ${won && !isDaily ? mastermindResultHtml(run) : ''}
    ${
      !won && culprit
        ? `<div class="truth-reveal">
            <h3>${t('真実の記録', 'What really happened')}</h3>
            <p>${t('真犯人', 'Culprit')}: <b>${culprit.name}（${culprit.role}）</b></p>
            <ul>${c.contradictions.map((p) => `<li><b>${p.title}</b>: ${p.explanation}</li>`).join('')}</ul>
          </div>`
        : ''
    }
    <div class="score-breakdown">
      <div>${t('最終スコア', 'Final score')} <b>${run.score}</b></div>
      <div>${t('解決事件数', 'Cases solved')} <b>${run.solvedCases}/${goal}</b></div>
      ${!isDaily && run.ranks?.length ? `<div>${t('ランク', 'Ranks')} <b>${run.ranks.join(' ')}</b></div>` : ''}
      <div>${t('事件番号', 'Case number')} <b>${run.seed}</b></div>
    </div>
    <div class="title-actions">
      <a class="btn-x big" href="${xPostUrl(buildShareText(run, state.meta.dailyClearedDates))}" target="_blank" rel="noopener noreferrer">${t('𝕏 で結果を投稿', 'Post on 𝕏')}</a>
      <button class="btn-daily big" data-act="share">📋 ${t('結果をコピー', 'Copy result')}</button>
      <button class="btn-primary big" data-act="retryseed">${t('同じ事件でもう一度', 'Retry same case')}</button>
      <button class="btn-secondary big" data-act="totitle">${t('タイトルへ戻る', 'Title')}</button>
    </div>
    ${won ? supportHtml() : ''}
  </div>`;
}
