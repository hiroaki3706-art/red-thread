import { state } from '../state';
import { boardHtml, topBarHtml } from './board';
import { mastermindHtml } from './mastermind';
import { modalHtml } from './modals';
import { caseClearHtml, perkDraftHtml, runEndHtml } from './results';
import { showdownHtml } from './showdown';
import { drawThreads } from './threads';
import { titleHtml } from './title';

function screenHtml(): string {
  const { run, screen } = state;
  if (screen === 'title' || !run) return titleHtml();
  switch (screen) {
    case 'board':
      return boardHtml(run);
    case 'mastermind':
      return mastermindHtml(run);
    case 'showdown':
      return showdownHtml(run);
    case 'caseClear':
      return caseClearHtml(run);
    case 'perkDraft':
      return perkDraftHtml(run);
    case 'runEnd':
      return runEndHtml(run);
  }
}

export function render(): void {
  const app = document.getElementById('app') as HTMLElement;
  // 再描画でボードのスクロール位置とキーボードの操作位置が失われないようにする
  const board = document.getElementById('corkboard');
  const scroll = board ? { left: board.scrollLeft, top: board.scrollTop } : null;
  const mainScroll = state.screen === 'mastermind' ? app.querySelector('main')?.scrollTop : undefined;
  const focusedCard = (document.activeElement as HTMLElement | null)?.dataset.card;

  const header = state.screen !== 'title' && state.run ? topBarHtml(state.run) : '';
  app.innerHTML = `${header}<main>${screenHtml()}</main>${modalHtml(state.modal)}`;

  if (mainScroll) app.querySelector('main')?.scrollTo(0, mainScroll);
  if (state.screen !== 'board' || !state.run) return;
  if (scroll) document.getElementById('corkboard')?.scrollTo(scroll);
  if (focusedCard) {
    app.querySelector<HTMLElement>(`[data-card="${focusedCard}"]`)?.focus({ preventScroll: true });
  }
  state.newlyUnlockedIds.clear();
  const { currentCase } = state.run;
  requestAnimationFrame(() => drawThreads(currentCase, state.selectedCardId));
}
