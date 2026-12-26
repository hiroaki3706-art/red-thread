import { TOTAL_CASES } from '../constants';
import { SUSPECT_POOL, suspectSvg } from '../data';
import { t } from '../i18n';
import { TRAITS, clueText, traitsOf } from '../logic/mastermind';
import { state } from '../state';
import type { RunState } from '../types';

export function cluesHtml(run: RunState): string {
  const clues = run.clues ?? [];
  if (run.mode === 'daily') return '';
  const items = clues.map((trait) => `<li>🔎 ${clueText(run.seed, trait)}</li>`).join('');
  return `<div class="truth-reveal">
    <h3>${t('黒幕の手がかり', 'Clues to the mastermind')} (${clues.length}/${TOTAL_CASES})</h3>
    ${items ? `<ul class="clue-list">${items}</ul>` : `<p>${t('最終対決で自白を引き出すと、手がかりが手に入ります。', 'Win a showdown to draw out a clue.')}</p>`}
  </div>`;
}

export function mastermindHtml(run: RunState): string {
  const cards = SUSPECT_POOL.map((s) => {
    const picked = state.mastermindPick === s.initials;
    const tags = traitsOf(s.initials)
      .map((has, i) => `<span class="trait">${TRAITS[i].tags[has ? 0 : 1]}</span>`)
      .join('');
    return `<button class="line-card ${picked ? 'picked' : ''}" data-act="pickmastermind" data-id="${s.initials}" aria-pressed="${picked}">
      <div class="polaroid">${suspectSvg(s.color, s.styleIdx)}</div>
      <b>${s.name}</b><small>${s.role}</small>
      <div class="traits">${tags}</div>
    </button>`;
  }).join('');
  const picked = SUSPECT_POOL.find((s) => s.initials === state.mastermindPick);

  return `<div class="center-panel wide showdown">
    <div class="kicker">${t('真相', 'THE TRUTH')}</div>
    <h2>🕸️ ${t('すべての糸を引いていたのは誰だ？', 'Who was pulling every thread?')}</h2>
    <p class="modal-sub">${t('手がかりすべてに当てはまる人物を選んでください。告発は一度きりです。', 'Pick the person who matches every clue. You only get one accusation.')}</p>
    ${cluesHtml(run)}
    <div class="lineup">${cards}</div>
    <div class="lineup-action">
      <button class="btn-primary big" data-act="accusemastermind" ${picked ? '' : 'disabled'}>${picked ? t(`${picked.name}を黒幕として告発する`, `Accuse ${picked.name}`) : t('人物を選んでください', 'Select a person')}</button>
    </div>
  </div>`;
}
