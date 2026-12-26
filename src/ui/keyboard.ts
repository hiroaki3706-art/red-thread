import * as game from '../controller';
import { state } from '../state';
import { render } from '../views/render';

function escape(): void {
  if (state.modal) return game.closeModal();
  if (state.selectedCardId) state.selectedCardId = null;
  else state.filterSuspectId = null;
  render();
}

export function bindKeyboard(): void {
  window.addEventListener('keydown', (ev) => {
    // ブラウザのショートカット（再読み込みや全選択など）は奪わない
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing || ev.repeat) return;
    const target = ev.target as HTMLElement;
    if (target.matches('input, textarea')) return;
    if (ev.key === 'Escape') return escape();

    const key = ev.key.toLowerCase();
    if (key === 'm') return game.mute();
    if (state.screen !== 'board' || !state.run) return;
    if (key === 'a' && (state.modal === null || state.modal === 'accuse')) {
      return state.modal ? game.closeModal() : game.openModal('accuse');
    }
    if (state.modal) return;

    if (target.dataset.card && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      game.selectCard(target.dataset.card);
    } else if (key === 'n') {
      ev.preventDefault();
      game.addNote();
    } else if (key === 'r') {
      game.alignCards();
    } else if (/^[1-6]$/.test(key)) {
      const suspect = state.run.currentCase.suspects[Number(key) - 1];
      if (suspect) game.toggleFilter(suspect.id);
    }
  });
}
