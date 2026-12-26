import { sfx } from '../audio';
import { DRAG_THRESHOLD_PX } from '../constants';
import * as game from '../controller';
import { state } from '../state';
import { drawThreads } from '../views/threads';

interface Drag {
  mode: 'thread' | 'card' | 'note';
  id: string;
  moved: boolean;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
}

let drag: Drag | null = null;

const clampPct = (v: number): number => Number(Math.max(7, Math.min(93, v)).toFixed(2));

function begin(ev: PointerEvent): void {
  const c = state.run?.currentCase;
  if (!c || state.screen !== 'board' || state.modal || ev.button !== 0) return;
  const target = ev.target as HTMLElement;
  if (target.closest('button, textarea')) return;

  const start = (mode: Drag['mode'], id: string, orig = { x: 0, y: 0 }): void => {
    drag = { mode, id, moved: false, startX: ev.clientX, startY: ev.clientY, origX: orig.x, origY: orig.y };
  };
  const pin = target.closest<HTMLElement>('[data-pin]');
  if (pin?.dataset.pin) return start('thread', pin.dataset.pin);

  const noteBar = target.closest<HTMLElement>('[data-note-drag]');
  const note = c.notes.find((n) => n.id === noteBar?.dataset.noteDrag);
  if (note) return start('note', note.id, note);

  const cardEl = target.closest<HTMLElement>('[data-card]');
  const card = c.cards.find((x) => x.id === cardEl?.dataset.card);
  if (card) start('card', card.id, card);
}

function move(ev: PointerEvent): void {
  const c = state.run?.currentCase;
  const canvas = document.getElementById('boardCanvas');
  if (!drag || !c || !canvas) return;

  const dx = ev.clientX - drag.startX;
  const dy = ev.clientY - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
    drag.moved = true;
    if (drag.mode === 'thread') sfx.stretch();
  }
  if (!drag.moved) return;

  const rect = canvas.getBoundingClientRect();
  if (drag.mode === 'thread') {
    drawThreads(c, null, { fromId: drag.id, x: ev.clientX - rect.left, y: ev.clientY - rect.top });
    return;
  }
  const { id, mode } = drag;
  const item = mode === 'card' ? c.cards.find((x) => x.id === id) : c.notes.find((n) => n.id === id);
  const el = canvas.querySelector<HTMLElement>(`[data-${mode}="${id}"]`);
  if (!item || !el) return;
  item.x = clampPct(drag.origX + (dx / rect.width) * 100);
  item.y = clampPct(drag.origY + (dy / rect.height) * 100);
  el.style.left = `${item.x}%`;
  el.style.top = `${item.y}%`;
  drawThreads(c, state.selectedCardId);
}

function end(ev: PointerEvent): void {
  const done = drag;
  drag = null;
  const c = state.run?.currentCase;
  if (!done || !c || state.screen !== 'board') return;

  if (done.moved && done.mode !== 'thread') {
    game.persist();
    return;
  }
  if (done.mode === 'note') return;

  const toId = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-card]')?.dataset.card;
  if (done.moved) {
    if (toId && toId !== done.id) game.link(done.id, toId);
    else drawThreads(c, state.selectedCardId);
  } else if (toId === done.id) {
    game.selectCard(done.id);
  }
}

export function bindDrag(app: HTMLElement): void {
  app.addEventListener('pointerdown', begin);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', () => {
    drag = null;
    if (state.screen === 'board' && state.run) drawThreads(state.run.currentCase, state.selectedCardId);
  });
}
