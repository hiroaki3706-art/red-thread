// 入口。画面の操作を受け付けて、時間を進める。
import './style.css';
import { sfx } from '../audio';
import { CHAT_MAX, CODE_LENGTH, isDeviceAction, normalizeCode } from './online/match';
import { unlock } from './rules';
import { enableDrag } from './ui/desktop';
import { ctx } from './app/state';
// draft.ts は読み込み時に、保存した下書きも復元する
import { editDraft } from './app/draft';
import { chapterView, dailyView, sharedView, show } from './app/factory';
import { render, press, release, endPress } from './app/render';
import { glitch } from './app/effects';
import { goHome } from './app/connection';
import { apply, typeCommand, tick } from './app/play';
import { openRoom } from './app/online';
import { act, operatePid } from './app/actions';

const TICK_MS = 1000;

const app = document.getElementById('app') as HTMLElement;

app.addEventListener('pointerdown', press);
const releaseLater = () => window.setTimeout(release, 0);
window.addEventListener('pointerup', releaseLater);
window.addEventListener('pointercancel', releaseLater);

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el?.dataset.act) return;
  const name = el.dataset.act;
  endPress();
  act(name, el.dataset.id ?? '');
  render();
  if (name === 'open') document.querySelector('aside')?.scrollIntoView({ block: 'nearest' });
  if (['home', 'jump', 'daily', 'practice', 'story', 'lobby', 'again', 'base', 'maker', 'cpu', 'h-again', 'tutorial', 'ed-test', 'play-work'].includes(name)) window.scrollTo(0, 0);
});

document.body.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-scam]');
  if (!el) return;
  el.closest('.scam')?.remove();
  if (el.dataset.scam !== 'trap' || ctx.screen.name !== 'game') return;
  const view = ctx.screen.view;
  view.state = { ...view.state, turns: view.state.turns + 1, log: [...view.state.log, '偽の警告のボタンが押されました'] };
  view.message = 'それは偽の警告でした。本物の警告は、押させるためのボタンを出しません（手数+1）。';
  sfx.bsod();
  glitch();
  render();
});

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  const data = new FormData(form);
  if (form.hasAttribute('data-join')) {
    const code = normalizeCode(String(data.get('code') ?? ''));
    if (ctx.screen.name !== 'lobby') return;
    if (code.length < CODE_LENGTH) {
      ctx.screen.lobby.error = `合言葉は${CODE_LENGTH}文字です。相手の画面をもう一度確かめてください。`;
      return render();
    }
    void openRoom(ctx.screen.lobby.kind, code, false);
    return;
  }
  if (ctx.screen.name !== 'game') return;
  const view = ctx.screen.view;
  if (form.hasAttribute('data-cmd')) {
    const input = form.querySelector('input') as HTMLInputElement;
    const line = input.value;
    input.value = '';
    typeCommand(view, line);
    render();
    const output = app.querySelector('[data-console]');
    if (output) output.scrollTop = output.scrollHeight;
    app.querySelector<HTMLInputElement>('input[name="cmd"]')?.focus();
    return;
  }
  if (form.hasAttribute('data-chat')) {
    const input = form.querySelector('input') as HTMLInputElement;
    const text = input.value.trim().slice(0, CHAT_MAX);
    if (!text || !view.online) return;
    ctx.link?.send({ t: 'chat', text });
    view.online.chat.push({ mine: true, text });
    input.value = '';
  } else if (form.hasAttribute('data-pidop')) {
    const op = (ev.submitter as HTMLButtonElement | null)?.value || 'suspend';
    if (isDeviceAction(op)) operatePid(view, Number(data.get('pid')), op);
  } else {
    apply(view, unlock(view.stage, view.state, form.dataset.unlock ?? '', String(data.get('code') ?? '')), sfx.shield);
  }
  render();
});

app.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (ctx.screen.name !== 'maker' || !el.dataset.edit) return;
  editDraft(el.dataset.edit, el.type === 'checkbox' ? el.checked : el.value);
});

enableDrag(app, (key, point) => {
  if (ctx.screen.name === 'game') ctx.screen.view.positions[key] = point;
});
window.matchMedia('(min-width: 900px)').addEventListener('change', () => render());

app.addEventListener('change', (ev) => {
  const select = ev.target as HTMLElement;
  if (ctx.screen.name === 'maker' && select.dataset.edit) {
    // 選択肢の表示名（相手のファイル名など）を更新する
    if (!(select instanceof HTMLTextAreaElement)) render();
    return;
  }
  if (!(select instanceof HTMLSelectElement) || !select.hasAttribute('data-chapter')) return;
  show(chapterView(Number(select.value)));
  render();
});

/** 友だちから届いたURLを開く */
function openFromUrl(): void {
  if (location.hash === '#daily') return show(dailyView());
  if (!location.hash.startsWith('#s=')) return;
  const shared = sharedView(location.hash.slice(3));
  if (shared) show(shared);
  else goHome('この問題のURLは壊れています。送ってくれた人に、もう一度コピーしてもらってください。');
}

window.addEventListener('hashchange', () => {
  openFromUrl();
  render();
});
window.setInterval(tick, TICK_MS);
openFromUrl();
render();
