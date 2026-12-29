// マウス・タッチ・キーボードの受付。
import * as ctl from './controller';
import { TOOL_IDS } from './data';
import * as engine from './game/engine';
import { game } from './game/state';
import { overlaps, throwVelocity, type Sample } from './logic/rules';
import { track } from './metrics';
import * as desk from './ui/desktop';
import { floatText } from './ui/fx';

interface Drag {
  id: string;
  dx: number;
  dy: number;
  /** 掴んだ位置。マウス反転中はここを中心に逆へ動く */
  from: { x: number; y: number };
  samples: Sample[];
}

let drag: Drag | null = null;

const local = (ev: PointerEvent): { x: number; y: number } => {
  const origin = desk.areaOrigin();
  return { x: ev.clientX - origin.x, y: ev.clientY - origin.y };
};
/** 掴んでいる窓が実際に向かう位置 */
const steer = (p: { x: number; y: number }, from: { x: number; y: number }) =>
  game.hazard === 'mirror' ? { x: 2 * from.x - p.x, y: 2 * from.y - p.y } : p;
const findWin = (id: string | undefined) => game.windows.find((w) => w.id === id);
const pointerRect = (p: { x: number; y: number }) => ({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 });

function onClick(ev: MouseEvent): void {
  const target = ev.target as HTMLElement;
  const winEl = target.closest<HTMLElement>('[data-win]');
  if (winEl) {
    const win = findWin(winEl.dataset.win);
    if (!win || !ctl.isPlaying()) return;
    const wact = target.closest<HTMLElement>('[data-wact]')?.dataset.wact;
    if (game.targeting === 'kill') engine.killTarget(win.id);
    else if (wact === 'close') engine.closeButton(win);
    else if (wact === 'trap') engine.trapButton(win);
    return;
  }
  if (target.closest('a.support')) {
    track('night-shift', 'buy_click');
    return;
  }
  const actEl = target.closest<HTMLElement>('[data-act]');
  if (actEl?.dataset.act) {
    // ボタンにフォーカスが残ると Space で二重に反応する
    actEl.blur();
    ctl.act(actEl.dataset.act, actEl.dataset);
  }
}

function onPointerDown(ev: PointerEvent): void {
  Object.assign(ctl.pointer, local(ev));
  if (drag || !ctl.isPlaying() || game.targeting) return;
  const target = ev.target as HTMLElement;
  if (target.closest('button')) return;
  const win = findWin(target.closest<HTMLElement>('[data-win]')?.dataset.win);
  if (!win) return;
  const refusal = engine.grabRefusal(win);
  if (refusal) {
    floatText(win.x, win.y, refusal, 'info');
    return;
  }

  ev.preventDefault();
  win.flying = false;
  desk.setFlying(win, false);
  engine.bringToFront(win);
  engine.setDragging(win.id);
  desk.place(win);
  desk.setDraggingClass(win, true);
  const p = local(ev);
  drag = { id: win.id, dx: p.x - win.x, dy: p.y - win.y, from: p, samples: [{ ...p, t: ev.timeStamp }] };
}

function onPointerMove(ev: PointerEvent): void {
  const p = local(ev);
  Object.assign(ctl.pointer, p);
  if (!drag || !ctl.isPlaying()) return;
  const win = findWin(drag.id);
  if (!win) return;
  const { w, h } = desk.bounds();
  const aim = steer(p, drag.from);
  win.x = Math.min(Math.max(0, aim.x - drag.dx), Math.max(0, w - 60));
  win.y = Math.min(Math.max(0, aim.y - drag.dy), Math.max(0, h - 40));
  drag.samples = [...drag.samples.slice(-8), { ...aim, t: ev.timeStamp }];
  desk.place(win);
  desk.setTrashHot(overlaps(desk.trashRect(), pointerRect(aim)));
}

function release(ev: PointerEvent): void {
  if (!drag) return;
  const { id, samples, from } = drag;
  drag = null;
  engine.setDragging(null);
  desk.setTrashHot(false);
  const win = findWin(id);
  if (!win) return;
  desk.setDraggingClass(win, false);
  if (!ctl.isPlaying() || ev.type === 'pointercancel') return;

  if (overlaps(desk.trashRect(), pointerRect(steer(local(ev), from)))) {
    engine.dropInTrash(win);
    return;
  }
  const velocity = throwVelocity(samples, ev.timeStamp);
  if (velocity) engine.launch(win, velocity.vx, velocity.vy);
}

function onKey(ev: KeyboardEvent): void {
  if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const key = ev.key.toLowerCase();
  if (key === 'm') return ctl.toggleSound();
  if (key === 'escape' && ctl.overlay !== 'none') return ctl.setOverlay('none');
  if (ctl.screen === 'bsod') {
    if (key === 'r') ctl.act('retry', {});
    else if (key === 'escape') ctl.showTitle();
    return;
  }
  if (ctl.screen !== 'desktop') return;

  if (key === ' ') {
    ev.preventDefault();
    ctl.act('pause', {});
  } else if (key === 'escape') {
    if (game.targeting) engine.cancelTargeting();
    else ctl.setOverlay('pause');
  } else if (ctl.isPlaying() && /^[1-5]$/.test(key)) {
    engine.useTool(TOOL_IDS[Number(key) - 1]);
  }
}

export function bindInput(root: HTMLElement): void {
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => ctl.handleVisibility(document.hidden));
}
