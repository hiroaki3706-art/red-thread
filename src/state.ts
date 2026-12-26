import { loadMeta } from './storage';
import type { ContradictionPair, RunState } from './types';

export type Screen = 'title' | 'board' | 'showdown' | 'mastermind' | 'perkDraft' | 'caseClear' | 'runEnd';
export type Modal = 'accuse' | 'brief' | 'log' | 'achievements' | 'help' | 'confirmNew' | 'confirmDaily' | 'archive';

export const state = {
  screen: 'title' as Screen,
  meta: loadMeta(),
  run: null as RunState | null,
  modal: null as Modal | null,
  selectedCardId: null as string | null,
  filterSuspectId: null as string | null,
  lastContradiction: null as ContradictionPair | null,
  seedInput: '',
  mastermindPick: null as string | null,
  /** 確認画面の後で始める特別事件の日付 */
  pendingDate: '',
  /** 挑戦状リンクで届いた事件番号 */
  challengeSeed: null as number | null,
  newlyUnlockedIds: new Set<string>(),
  shakingIds: new Set<string>(),
};

export function resetCaseUi(): void {
  state.modal = null;
  state.selectedCardId = null;
  state.filterSuspectId = null;
  state.lastContradiction = null;
  state.newlyUnlockedIds.clear();
  state.shakingIds.clear();
}
