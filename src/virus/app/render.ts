// 描画。
import { homeHtml, lobbyHtml } from '../ui/home';
import { editorHtml } from '../ui/editor';
import { heistHtml } from '../ui/heist';
import { baseHtml } from '../ui/meta';
import { modeOf, pageHtml } from '../views';
import { ctx } from './state';
import { homeInfo } from './factory';

const app = document.getElementById('app') as HTMLElement;

// ---- 描画 ----

/** 指を押している間に描き直すと、そのクリックが失われる */
let pressing = false;
let pending = false;

export function render(): void {
  if (pressing) {
    pending = true;
    return;
  }
  // 相手の操作や時間で描き直しても、入力中の文字は残す
  const active = document.activeElement;
  const typing = (active instanceof HTMLInputElement && active.type !== 'checkbox') || active instanceof HTMLTextAreaElement
    ? { name: active.name, value: active.value } : null;
  const scrolls = Array.from(app.querySelectorAll<HTMLElement>('[data-scroll]'), (el) => [el.dataset.scroll, el.scrollTop] as const);
  const view = ctx.screen.name === 'game' ? ctx.screen.view : null;
  const depth = !view ? 0 : modeOf(view.index) === 'hard' ? 3 : view.index < 0 ? 2 : Math.floor(view.index / 2);
  document.body.dataset.depth = String(depth);
  document.body.dataset.screen = ctx.screen.name;
  app.innerHTML = ctx.screen.name === 'home' ? homeHtml(homeInfo(ctx.screen.notice))
    : ctx.screen.name === 'base' ? baseHtml(ctx.profile)
      : ctx.screen.name === 'maker' ? editorHtml(ctx.draft, ctx.profile, ctx.screen.notice)
        : ctx.screen.name === 'heist' ? heistHtml(ctx.screen.heist)
        : ctx.screen.name === 'lobby' ? lobbyHtml(ctx.screen.lobby) : pageHtml(ctx.screen.view);
  if (typing) {
    const input = app.querySelector<HTMLInputElement>(`[name="${typing.name}"]`);
    if (input) {
      input.value = typing.value;
      input.focus({ preventScroll: true });
    }
  }
  scrolls.forEach(([key, top]) => {
    const el = app.querySelector(`[data-scroll="${key}"]`);
    if (el) el.scrollTop = top;
  });
}

export function press(): void {
  pressing = true;
}

export function release(): void {
  pressing = false;
  if (pending) {
    pending = false;
    render();
  }
}

/** クリックの処理中は、指が離れた扱いにしてすぐ描き直せるようにする */
export function endPress(): void {
  pressing = false;
}
