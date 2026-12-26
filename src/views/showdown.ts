import { t } from '../i18n';
import { SHOWDOWN_MAX_MISSES, showdownChoices, showdownRounds } from '../logic/showdown';
import type { RunState } from '../types';
import { portrait } from './common';

export function showdownHtml(run: RunState): string {
  const c = run.currentCase;
  const duel = run.showdown;
  const culprit = c.suspects.find((s) => s.isCulprit);
  const rounds = showdownRounds(c);
  if (!duel || !culprit || !rounds[duel.round]) return '';

  const choices = showdownChoices(c)
    .map(
      (card) => `<button class="present-card" data-act="present" data-id="${card.id}">
        <b>${card.title}</b><span>${card.body}</span>
      </button>`,
    )
    .join('');
  const wall = '🧱'.repeat(rounds.length - duel.round) + '💥'.repeat(duel.round);
  const chances = '●'.repeat(SHOWDOWN_MAX_MISSES - duel.misses) + '○'.repeat(duel.misses);

  return `<div class="center-panel wide showdown">
    <div class="kicker">${t('最終対決', 'SHOWDOWN')}</div>
    ${portrait(culprit, true)}
    <h2>${culprit.name}</h2>
    <blockquote class="retort">${t('「', '"')}${rounds[duel.round].retort}${t('」', '"')}</blockquote>
    <div class="duel-status">
      <span>${t('犯人の壁', 'Their defence')} ${wall}</span>
      <span>${t('突きつけ機会', 'Chances')} <b>${chances}</b></span>
    </div>
    <p class="modal-sub">${t('この反論を崩す証拠を突きつけてください。', 'Present the evidence that breaks this claim.')}</p>
    <div class="present-grid">${choices}</div>
  </div>`;
}
