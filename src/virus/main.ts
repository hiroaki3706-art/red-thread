import './style.css';
import { sfx, toggleMute } from '../audio';
import { deleteFile, initialState, kill, reboot, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { STAGES } from './stages';
import type { Result } from './types';
import { pageHtml, type Tab, type View } from './views';

const SAVE_KEY = 'virus-progress';
/** 3章だった試作版の記録。遊んだ人は第4章まで選べるようにする */
const OLD_SAVE_KEY = 'virus-stage';

const app = document.getElementById('app') as HTMLElement;

function savedProgress(): number {
  try {
    const saved = localStorage.getItem(SAVE_KEY) ?? (localStorage.getItem(OLD_SAVE_KEY) === '2' ? '3' : '0');
    return Math.min(STAGES.length - 1, Math.max(0, Number(saved) || 0));
  } catch {
    return 0;
  }
}

function saveProgress(reached: number): void {
  try {
    localStorage.setItem(SAVE_KEY, String(reached));
  } catch (error) {
    console.warn('Could not save progress', error);
  }
}

function freshView(index: number, reached: number): View {
  return {
    index, reached, state: initialState(STAGES[index]), tab: 'procs', selected: null, showHidden: false,
    hintsShown: 0, marks: new Set(), message: '', voice: '', overlay: 'greeting',
  };
}

const start = savedProgress();
let view = freshView(start, start);

function render(): void {
  document.body.dataset.depth = String(Math.floor(view.index / 2));
  app.innerHTML = pageHtml(view);
}

function glitch(): void {
  document.body.classList.remove('glitch');
  void document.body.offsetWidth;
  document.body.classList.add('glitch');
}

function apply(result: Result, sound: () => void = () => {}): void {
  view.state = result.state;
  view.message = result.message;
  view.voice = '';
  if (result.outcome === 'ok') sound();
  else if (result.outcome === 'refused') sfx.error();
  else if (result.outcome === 'revived') {
    view.voice = STAGES[view.index].taunt;
    sfx.error();
    sfx.whisper();
    glitch();
  } else if (result.outcome === 'destroyed') {
    view.overlay = 'destroyed';
    sfx.bsod();
    glitch();
  } else {
    view.overlay = 'cleared';
    view.reached = Math.max(view.reached, Math.min(STAGES.length - 1, view.index + 1));
    saveProgress(view.reached);
    sfx.morning();
  }
}

function act(name: string, id: string): void {
  const stage = STAGES[view.index];
  switch (name) {
    case 'tab': view.tab = id as Tab; return;
    case 'open': view.selected = id; return;
    case 'mark':
      if (!view.marks.delete(id)) view.marks.add(id);
      return;
    case 'hidden': view.showHidden = !view.showHidden; return;
    case 'kill': return apply(kill(stage, view.state, id), sfx.kill);
    case 'suspend':
    case 'resume': return apply(setSuspended(stage, view.state, id, name === 'suspend'), sfx.freeze);
    case 'delete': return apply(deleteFile(stage, view.state, id), sfx.shred);
    case 'startup': return apply(toggleStartup(stage, view.state, id), sfx.shield);
    case 'network': return apply(toggleNetwork(stage, view.state), sfx.shield);
    case 'reboot': return apply(reboot(stage, view.state), sfx.boot);
    case 'hint': view.hintsShown++; return;
    case 'mute': toggleMute(); return;
    case 'begin':
      view.overlay = null;
      sfx.whisper();
      return;
    case 'restart': view = { ...freshView(view.index, view.reached), overlay: null }; return;
    case 'jump': view = freshView(Number(id), view.reached); return;
  }
}

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el?.dataset.act) return;
  act(el.dataset.act, el.dataset.id ?? '');
  render();
  if (el.dataset.act === 'open') document.querySelector('aside')?.scrollIntoView({ block: 'nearest' });
  if (el.dataset.act === 'jump') window.scrollTo(0, 0);
});

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  const code = String(new FormData(form).get('code') ?? '');
  apply(unlock(STAGES[view.index], view.state, form.dataset.unlock ?? '', code), sfx.shield);
  render();
});

app.addEventListener('change', (ev) => {
  const select = ev.target as HTMLElement;
  if (!(select instanceof HTMLSelectElement)) return;
  view = freshView(Number(select.value), view.reached);
  render();
});

render();
