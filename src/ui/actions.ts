import * as game from '../controller';
import { state } from '../state';
import type { PerkId } from '../types';
import { render } from '../views/render';

type Handler = (el: HTMLElement) => void;

const HANDLERS: Record<string, Handler> = {
  newrun: () => game.requestStart(false),
  daily: () => game.requestStart(true),
  confirmnewrun: () => game.startRun(false),
  confirmdaily: () => game.startRun(true, '', state.pendingDate),
  playdate: (el) => game.requestStart(true, el.dataset.date),
  openarchive: () => game.openModal('archive'),
  lang: () => game.changeLang(),
  resume: () => game.resumeRun(),
  home: () => game.goHome(),
  totitle: () => {
    state.run = null;
    state.screen = 'title';
    render();
  },
  retryseed: () => game.retryRun(),
  share: () => game.shareResult(),
  mute: () => game.mute(),
  copyseed: () => game.copySeed(),
  addnote: () => game.addNote(),
  delnote: (el) => game.deleteNote(el.dataset.id ?? ''),
  brief: () => game.openModal('brief'),
  log: () => game.openModal('log'),
  help: () => game.openModal('help'),
  openach: () => game.openModal('achievements'),
  openaccuse: () => game.openModal('accuse'),
  closemodal: () => game.closeModal(),
  align: () => game.alignCards(),
  pickmastermind: (el) => game.pickMastermind(el.dataset.id ?? ''),
  accusemastermind: () => game.confirmMastermind(),
  present: (el) => game.present(el.dataset.id ?? ''),
  filter: (el) => game.toggleFilter(el.dataset.id ?? ''),
  accuse: (el) => game.accuseSuspect(el.dataset.id ?? ''),
  closebanner: () => {
    state.lastContradiction = null;
    render();
  },
  useperk: (el) => game.usePerk(el.dataset.perk as PerkId),
  todraft: () => game.openPerkDraft(),
  pickperk: (el) => game.pickPerk(el.dataset.perk as PerkId),
};

export function bindActions(app: HTMLElement): void {
  app.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement;
    const actEl = target.closest<HTMLElement>('[data-act]');
    if (actEl) {
      const act = actEl.dataset.act ?? '';
      // モーダル内の余白クリックでは閉じない
      const insidePanel = act === 'closemodal' && target.closest('[data-stop]') && !actEl.matches('button');
      if (!insidePanel) HANDLERS[act]?.(actEl);
      return;
    }
    if (state.selectedCardId && !target.closest('.ev-card, .sticky-note')) {
      state.selectedCardId = null;
      render();
    }
  });

  app.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement;
    if (target.id === 'seedInput') {
      state.seedInput = target.value;
      return;
    }
    const note = state.run?.currentCase.notes.find((n) => n.id === target.dataset.noteInput);
    if (note) {
      note.text = target.value;
      game.persist();
    }
  });
}
