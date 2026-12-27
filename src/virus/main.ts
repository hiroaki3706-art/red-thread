import './style.css';
import { sfx, toggleMute } from '../audio';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { ALL_STAGES, HARD_STAGES, STAGES } from './stages';
import type { Result } from './types';
import { firstOf, modeOf, pageHtml, type Mode, type Reached, type Tab, type View } from './views';

const SAVE_KEYS: Record<Mode, string> = { easy: 'virus-progress', hard: 'virus-progress-hard' };
const LAST_KEY = 'virus-last';
/** 3章だった試作版の記録。遊んだ人は第4章まで選べるようにする */
const OLD_SAVE_KEY = 'virus-stage';
const COUNTS: Record<Mode, number> = { easy: STAGES.length, hard: HARD_STAGES.length };

const app = document.getElementById('app') as HTMLElement;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    console.warn('Could not save progress', error);
  }
}

const clampTo = (raw: string | null, count: number): number => Math.min(count - 1, Math.max(0, Number(raw) || 0));

function savedReached(): Reached {
  const easy = read(SAVE_KEYS.easy) ?? (read(OLD_SAVE_KEY) === '2' ? '3' : '0');
  return { easy: clampTo(easy, COUNTS.easy), hard: clampTo(read(SAVE_KEYS.hard), COUNTS.hard) };
}

function freshView(index: number, reached: Reached): View {
  write(LAST_KEY, index);
  return {
    index, reached, state: initialState(ALL_STAGES[index]), tab: 'procs', selected: null, showHidden: false,
    hintsShown: 0, marks: new Set(), message: '', voice: '', overlay: 'greeting',
  };
}

const reached = savedReached();
let view = freshView(read(LAST_KEY) === null ? reached.easy : clampTo(read(LAST_KEY), ALL_STAGES.length), reached);

function render(): void {
  document.body.dataset.depth = modeOf(view.index) === 'hard' ? '3' : String(Math.floor(view.index / 2));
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
    view.voice = ALL_STAGES[view.index].taunt;
    sfx.error();
    sfx.whisper();
    glitch();
  } else if (result.outcome === 'destroyed') {
    view.overlay = 'destroyed';
    sfx.bsod();
    glitch();
  } else {
    view.overlay = 'cleared';
    const mode = modeOf(view.index);
    view.reached[mode] = Math.max(view.reached[mode], Math.min(COUNTS[mode] - 1, view.index - firstOf(mode) + 1));
    write(SAVE_KEYS[mode], view.reached[mode]);
    sfx.morning();
  }
}

function act(name: string, id: string): void {
  const stage = ALL_STAGES[view.index];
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
    case 'repair': return apply(repair(stage, view.state, id), sfx.shield);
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

/** 一覧に出ないプロセスは PID を指定して操作する */
function operatePid(pid: number, op: string): void {
  const stage = ALL_STAGES[view.index];
  const proc = stage.procs.find((p) => p.pid === pid);
  if (!proc || view.state.procs[proc.id] === 'stopped') {
    view.message = 'その PID のプロセスはありません';
    sfx.error();
    return;
  }
  if (op === 'kill') apply(kill(stage, view.state, proc.id), sfx.kill);
  else apply(setSuspended(stage, view.state, proc.id, op === 'suspend'), sfx.freeze);
}

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  if (form.hasAttribute('data-pidop')) {
    const op = (ev.submitter as HTMLButtonElement | null)?.value || 'suspend';
    operatePid(Number(new FormData(form).get('pid')), op);
    render();
    return;
  }
  const code = String(new FormData(form).get('code') ?? '');
  apply(unlock(ALL_STAGES[view.index], view.state, form.dataset.unlock ?? '', code), sfx.shield);
  render();
});

app.addEventListener('change', (ev) => {
  const select = ev.target as HTMLElement;
  if (!(select instanceof HTMLSelectElement)) return;
  view = freshView(Number(select.value), view.reached);
  render();
});

render();
