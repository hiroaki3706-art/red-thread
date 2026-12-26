import { sfx, toggleMute } from './audio';
import { SEED_PARAM } from './constants';
import { generateCase, layoutBoardCards } from './caseGen';
import { switchLang, t } from './i18n';
import { PERKS } from './data';
import { accuse, accuseMastermind, createRun, linkCards, presentEvidence } from './logic/game';
import type { ClearResult } from './logic/game';
import { createRng, parseSeed, todayDateStr } from './rng';
import { buildShareText } from './share';
import { resetCaseUi, state } from './state';
import type { Modal } from './state';
import { clearRun, isTutorialSeen, loadRun, markTutorialSeen, saveMeta, saveRun } from './storage';
import type { AchievementId, PerkId, RunState, StickyNote } from './types';
import { showAchievement, showCutIn, showToast } from './ui/toast';
import { render } from './views/render';

const SHAKE_MS = 450;

export function persist(): void {
  // 終了した捜査は保存しない（再開して得点し直せないように）
  if (state.run && state.screen !== 'runEnd') saveRun(state.run);
}

function unlock(ids: AchievementId[]): void {
  for (const id of ids) {
    if (state.meta.achievements.includes(id)) continue;
    state.meta.achievements.push(id);
    showAchievement(id);
  }
  saveMeta(state.meta);
}

export function openModal(modal: Modal): void {
  state.modal = modal;
  render();
}

export function closeModal(): void {
  if (state.modal === 'help') markTutorialSeen();
  state.modal = null;
  render();
}

function enterBoard(): void {
  state.screen = 'board';
  if (!isTutorialSeen()) state.modal = 'help';
}

export function startRun(daily: boolean, seedText = state.seedInput, date = todayDateStr()): void {
  state.meta.runs++;
  saveMeta(state.meta);
  state.run = createRun(daily ? 0 : parseSeed(seedText), daily ? date : undefined);
  resetCaseUi();
  // 使い終わった挑戦状は残さない
  if (state.challengeSeed !== null) {
    state.challengeSeed = null;
    state.seedInput = '';
    // 始めるまではURLに残し、再読み込みしても挑戦状が消えないようにする
    const url = new URL(location.href);
    url.searchParams.delete(SEED_PARAM);
    history.replaceState(null, '', url);
  }
  enterBoard();
  persist();
  sfx.reveal();
  render();
}

export function requestStart(daily: boolean, date = todayDateStr()): void {
  state.pendingDate = date;
  if (loadRun()) openModal(daily ? 'confirmDaily' : 'confirmNew');
  else startRun(daily, state.seedInput, date);
}

export function changeLang(): void {
  persist();
  switchLang();
}

export function retryRun(): void {
  const { run } = state;
  if (!run) return;
  if (run.mode === 'daily') startRun(true, '', run.currentCase.dailyDate);
  else startRun(false, String(run.seed));
}

export function resumeRun(): void {
  const saved = loadRun();
  if (!saved) {
    showToast(t('保存された捜査が見つかりません。「新しい捜査を開始」から始めてください。', 'No saved investigation found. Start with "New investigation".'), 'bad');
    render();
    return;
  }
  state.run = saved;
  resetCaseUi();
  if (saved.phase === 'board') enterBoard();
  else state.screen = saved.phase;
  render();
}

export function goHome(): void {
  persist();
  state.screen = 'title';
  state.modal = null;
  render();
}

export function link(idA: string, idB: string): void {
  const { run } = state;
  if (!run) return;
  state.selectedCardId = null;
  const result = linkCards(run, idA, idB);

  switch (result.kind) {
    case 'noTurns':
      sfx.snap();
      showToast(t('残りターンがありません。「犯人を告発する」で結論を出してください。', 'No turns left. Use "Accuse" to reach a verdict.'), 'bad');
      break;
    case 'weakClash':
      sfx.pin();
      showToast(t('確かに食い違いますが、これは決め手になりません（ターンは減りません）。客観的な記録を探してください。', 'These do conflict, but prove nothing (no turn lost). Look for a hard record.'));
      break;
    case 'wrong':
      sfx.snap();
      state.shakingIds = new Set([idA, idB]);
      showToast(
        result.absorbed
          ? t('⚡ 刑事の勘が発動！今回はターンが減りません。', '⚡ Hunch! No turn lost this time.')
          : t('この2枚は両立します（残りターン -1）。時刻・場所・行動の食い違いを探してください。', 'Both can be true (-1 turn). Look for clashing times, places or actions.'),
        'bad',
      );
      setTimeout(() => {
        state.shakingIds.clear();
        document.querySelectorAll('.ev-card.shake').forEach((el) => el.classList.remove('shake'));
      }, SHAKE_MS);
      break;
    case 'solved':
      sfx.contradiction();
      showCutIn(result.pair.isFatal ? t('決定的矛盾！', 'CHECKMATE!') : t('矛盾！', 'LIAR!'));
      state.lastContradiction = result.pair;
      result.unlocked.forEach((id) => state.newlyUnlockedIds.add(id));
      unlock(result.achievements);
      break;
  }
  persist();
  render();
}

export function selectCard(cardId: string): void {
  if (state.selectedCardId === null) {
    state.selectedCardId = cardId;
    sfx.pin();
    render();
  } else if (state.selectedCardId === cardId) {
    state.selectedCardId = null;
    render();
  } else {
    link(state.selectedCardId, cardId);
  }
}

export function accuseSuspect(suspectId: string): void {
  const { run, meta } = state;
  if (!run) return;
  state.modal = null;
  const result = accuse(run, suspectId);
  if (result.kind === 'ignored') {
    render();
    return;
  }

  if (result.kind === 'wrong') {
    sfx.fail();
    if (result.gameOver) {
      meta.bestScore = Math.max(meta.bestScore, run.score);
      clearRun();
      state.screen = 'runEnd';
    } else {
      showToast(t(`誤認逮捕！${result.suspect.name}は潔白でした（信頼度 残り${run.credibility}）`, `Wrong arrest! ${result.suspect.name} is innocent (trust left: ${run.credibility})`), 'bad');
    }
  } else if (result.kind === 'showdown') {
    sfx.contradiction();
    state.screen = 'showdown';
    showCutIn(t('最終対決', 'SHOWDOWN'));
  } else {
    completeCase(run, result);
  }
  saveMeta(meta);
  persist();
  render();
}

function completeCase(run: RunState, result: ClearResult): void {
  const { meta } = state;
  sfx.solve();
  meta.totalSolved++;
  meta.bestScore = Math.max(meta.bestScore, run.score);
  if (result.kind === 'runWon') {
    const date = run.currentCase.dailyDate;
    if (run.mode === 'campaign') meta.wins++;
    else if (date && !meta.dailyClearedDates.includes(date)) meta.dailyClearedDates.push(date);
    if (run.phase === 'mastermind') {
      state.mastermindPick = null;
      state.screen = 'mastermind';
      saveRun(run);
    } else {
      clearRun();
      state.screen = 'runEnd';
    }
  } else {
    state.screen = 'caseClear';
  }
  unlock(result.achievements);
}

export function pickMastermind(initials: string): void {
  state.mastermindPick = initials;
  sfx.pin();
  render();
}

export function confirmMastermind(): void {
  const { run, meta } = state;
  if (!run || !state.mastermindPick) return;
  const result = accuseMastermind(run, state.mastermindPick);
  if (!result) return;
  if (result.caught) {
    sfx.solve();
    showCutIn(t('黒幕逮捕！', 'UNMASKED!'));
    unlock(['mastermind']);
  } else {
    sfx.fail();
  }
  meta.bestScore = Math.max(meta.bestScore, run.score);
  saveMeta(meta);
  clearRun();
  state.screen = 'runEnd';
  render();
}

export function present(cardId: string): void {
  const { run } = state;
  if (!run) return;
  const result = presentEvidence(run, cardId);
  switch (result.kind) {
    case 'ignored':
      return;
    case 'hit':
      sfx.contradiction();
      showCutIn(t('崩れた！', 'BROKEN!'));
      break;
    case 'miss':
      sfx.snap();
      showToast(t('その証拠では崩せません。あと1回間違えると口を閉ざします。', 'That does not break it. One more miss and they stop talking.'), 'bad');
      break;
    default:
      if (result.confessed) showCutIn(t('自白！', 'CONFESSION!'));
      completeCase(run, result);
      saveMeta(state.meta);
  }
  persist();
  render();
}

function advanceCase(): void {
  const { run } = state;
  if (!run) return;
  run.caseNum++;
  run.currentCase = generateCase(run.caseNum, run.seed, run.perks);
  run.phase = 'board';
  resetCaseUi();
  state.screen = 'board';
  persist();
  render();
}

export function openPerkDraft(): void {
  const { run } = state;
  if (!run || run.phase !== 'caseClear') return;
  const available = (Object.keys(PERKS) as PerkId[]).filter((id) => !run.perks.includes(id));
  if (available.length === 0) {
    advanceCase();
    return;
  }
  run.draftOptions = createRng(run.seed + run.caseNum * 1337).shuffle(available).slice(0, 3);
  run.phase = 'perkDraft';
  state.screen = 'perkDraft';
  persist();
  render();
}

export function pickPerk(perkId: PerkId): void {
  const { run } = state;
  if (!run || run.phase !== 'perkDraft') return;
  run.perks.push(perkId);
  if (perkId === 'reputation') {
    run.maxCredibility++;
    run.credibility++;
  }
  sfx.reveal();
  advanceCase();
}

export function usePerk(perkId: PerkId): void {
  const c = state.run?.currentCase;
  if (!c || c.perkUsedThisCase[perkId]) return;
  const isOpen = (id: string): boolean => Boolean(c.cards.find((x) => x.id === id)?.unlocked);

  const target =
    perkId === 'polygraph'
      ? c.cards.find((x) => x.unlocked && x.isLie && !x.solved)?.id
      : c.contradictions.find((p) => !p.solved && isOpen(p.cardA) && isOpen(p.cardB))?.cardB;
  if (!target) {
    showToast(t('今ボードにあるカードには、反応する対象がありません。', 'Nothing on the board reacts right now.'));
    return;
  }
  c.perkUsedThisCase[perkId] = true;
  c.highlightedHintCardId = target;
  sfx.reveal();
  showToast(t(`${PERKS[perkId].icon} ${PERKS[perkId].name}：光っているカードに注目してください。`, `${PERKS[perkId].icon} ${PERKS[perkId].name}: check the glowing card.`), 'good');
  persist();
  render();
}

export function addNote(): void {
  const c = state.run?.currentCase;
  if (!c || state.screen !== 'board') return;
  const n = c.notes.length;
  const note: StickyNote = {
    id: `n${Date.now()}_${n}`,
    text: '',
    x: 18 + ((n * 9) % 55),
    y: 22 + ((n * 8) % 45),
    rot: Number((((n % 3) - 1) * 2.1).toFixed(1)),
  };
  c.notes.push(note);
  sfx.note();
  unlock(['note_taker']);
  persist();
  render();
  document.querySelector<HTMLTextAreaElement>(`[data-note-input="${note.id}"]`)?.focus();
}

export function deleteNote(noteId: string): void {
  const c = state.run?.currentCase;
  const note = c?.notes.find((n) => n.id === noteId);
  if (!c || !note) return;
  c.notes = c.notes.filter((n) => n !== note);
  persist();
  render();
  showToast(t('付箋を削除しました。', 'Note deleted.'), 'info', {
    label: t('元に戻す', 'Undo'),
    run: () => {
      // 別の事件に移った後は戻さない
      if (state.run?.currentCase !== c) return;
      c.notes.push(note);
      persist();
      render();
    },
  });
}

export function alignCards(): void {
  const c = state.run?.currentCase;
  if (!c) return;
  layoutBoardCards(c.cards, createRng(c.seed));
  sfx.pin();
  persist();
  render();
}

export function toggleFilter(suspectId: string): void {
  state.filterSuspectId = state.filterSuspectId === suspectId ? null : suspectId;
  render();
}

export function mute(): void {
  toggleMute();
  render();
}

async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done, 'good');
  } catch {
    showToast(t(`コピーできませんでした。ブラウザがコピーを許可していません。次の内容を手で控えてください：${text}`, `Could not copy: the browser blocked it. Please copy this by hand: ${text}`), 'bad');
  }
}

export function copySeed(): void {
  if (state.run) void copy(String(state.run.seed), t(`事件番号 ${state.run.seed} をコピーしました`, `Copied case number ${state.run.seed}`));
}

export function shareResult(): void {
  if (state.run) void copy(buildShareText(state.run, state.meta.dailyClearedDates), t('結果をコピーしました！', 'Result copied!'));
}
