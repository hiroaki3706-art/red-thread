// 画面の切り替えと操作の受け付け。
import './style.css';
import { isMuted, sfx, toggleMute } from '../audio';
import { track } from '../metrics';
import { share } from '../virus/share';
import { CHAPTERS, FULL_EDITION } from './chapters';
import { best, loadSave, writeSave, type Save } from './save';
import { act, grade, startSession, undo, type Action, type Session } from './session';
import { barHtml, clearedHtml, destroyedHtml, newUi, shellHtml, tabsFor, titleHtml, workHtml, type Tab, type Ui } from './view';
import { reaction, sceneLine, type Scene } from './voice';

const IDLE_MS = 45_000;
const REBOOT_MS = 1_600;

const app = document.querySelector<HTMLDivElement>('#app')!;
const save: Save = loadSave();
let index = 0;
let session: Session | null = null;
let ui: Ui = newUi();
let heard = new Set<Scene>();
let idleTimer = 0;
let idleCount = 0;
/** 再起動の演出中は操作を受け付けない */
let busy = false;
let destroyedMessage = '';

const el = (id: string) => document.getElementById(id)!;

function say(text: string, mine = false): void {
  const chat = el('chat');
  const line = document.createElement('p');
  line.textContent = text;
  if (mine) line.className = 'system';
  chat.append(line);
  chat.scrollTop = chat.scrollHeight;
}

/** 同じ場面の反応は、1章につき1回だけ */
function notice(scene: Scene): void {
  if (heard.has(scene)) return;
  heard.add(scene);
  say(sceneLine(scene));
}

function armIdle(): void {
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (session?.status !== 'playing') return;
    say(sceneLine('idle', idleCount++));
    sfx.whisper();
    armIdle();
  }, IDLE_MS);
}

function render(): void {
  if (!session) return;
  const stage = CHAPTERS[index];
  el('bar').innerHTML = barHtml(stage, session, isMuted());
  el('work').innerHTML = workHtml(stage, session, ui);
  el('overlay').innerHTML = session.status === 'destroyed' ? destroyedHtml(destroyedMessage)
    : session.status === 'cleared' ? clearedHtml(index, session, ui) : '';
  el('overlay').querySelector('button')?.focus();
}

function showTitle(): void {
  session = null;
  window.clearTimeout(idleTimer);
  app.innerHTML = titleHtml(save);
}

function startChapter(next: number): void {
  index = Math.min(Math.max(next, 0), CHAPTERS.length - 1);
  const stage = CHAPTERS[index];
  session = startSession(stage);
  ui = newUi();
  heard = new Set();
  app.innerHTML = shellHtml();
  say(stage.greeting);
  sfx.whisper();
  render();
  window.scrollTo(0, 0);
  armIdle();
}

function apply(action: Action): void {
  if (!session || session.status !== 'playing') return;
  const stage = CHAPTERS[index];
  const outcome = act(stage, session, action);
  session = outcome.session;
  const { result } = outcome;
  ui.notice = result.message;
  const line = reaction(stage, action, result);
  if (line) say(line);
  if (result.outcome === 'destroyed') {
    destroyedMessage = result.message;
    sfx.bsod();
    document.body.classList.add('shake');
    window.setTimeout(() => document.body.classList.remove('shake'), 500);
  } else if (result.outcome === 'cleared') {
    save.grades[index] = best(save.grades[index], grade(session.hints, session.mistakes));
    save.next = Math.max(save.next, index + 1);
    writeSave(save);
    track('ghost', 'chapter_clear', `ch-${index + 1}`);
    if (!FULL_EDITION && index === CHAPTERS.length - 1) {
      track('ghost', 'demo_clear', `ch-${index + 1}`);
    }
    sfx.morning();
  } else if (result.outcome === 'revived') sfx.error();
  else if (result.outcome === 'refused') sfx.spawn();
  else sfx.kill();
  render();
  armIdle();
}

/** 再起動は答え合わせなので、間を置いてから結果を見せる */
function rebootWithSuspense(): void {
  if (!session || session.status !== 'playing' || busy) return;
  busy = true;
  el('overlay').innerHTML = '<div class="rebooting" role="status"><p>再起動しています…</p><p>自動起動を実行中</p><p>……何かが、動くだろうか。</p></div>';
  sfx.heartbeat();
  window.setTimeout(() => {
    busy = false;
    if (session) apply({ type: 'reboot' });
  }, REBOOT_MS);
}

function hint(): void {
  if (!session || session.status !== 'playing') return;
  if (session.hints >= CHAPTERS[index].hints.length) return;
  session = { ...session, hints: session.hints + 1 };
  notice('hint');
  render();
}

function rewind(): void {
  if (!session || session.status === 'cleared') return;
  const before = session;
  session = undo(session);
  if (session === before) return;
  ui.notice = '1手戻しました';
  notice('undo');
  render();
}

function openTab(tab: Tab): void {
  if (!session || session.status !== 'playing') return;
  ui = { ...ui, tab, open: null, notice: '' };
  notice(tab);
  render();
  armIdle();
}

async function copyResult(): Promise<void> {
  if (!session) return;
  const rank = grade(session.hints, session.mistakes);
  ui.shared = await share(`GHOST PROCESS ${CHAPTERS[index].title}\n評価 ${rank}（ヒント ${session.hints}・やり直し ${session.mistakes}）\n${location.href.split('#')[0]}`);
  render();
}

app.addEventListener('click', (event) => {
  if ((event.target as HTMLElement).closest('a.buy')) {
    track('ghost', 'buy_click');
    return;
  }
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!target || busy) return;
  const { act: name, id = '' } = target.dataset;
  switch (name) {
    case 'start': {
      const next = Math.min(Math.max(Number(id) || 0, 0), CHAPTERS.length - 1);
      sfx.boot();
      track('ghost', 'start', `ch-${next + 1}`);
      startChapter(next);
      break;
    }
    case 'title': showTitle(); break;
    case 'retry': startChapter(index); break;
    case 'tab': openTab(id as Tab); break;
    case 'open': ui = { ...ui, open: id }; render(); el('work').querySelector('.detail')?.scrollIntoView({ block: 'nearest' }); break;
    case 'close': ui = { ...ui, open: null }; render(); break;
    case 'hidden': ui = { ...ui, showHidden: !ui.showHidden }; if (ui.showHidden) notice('hidden'); render(); break;
    case 'hint': hint(); break;
    case 'undo': rewind(); break;
    case 'mute': toggleMute(); render(); break;
    case 'share': void copyResult(); break;
    case 'reboot': rebootWithSuspense(); break;
    case 'network': apply({ type: 'network' }); break;
    case 'kill': case 'suspend': case 'resume': case 'delete': case 'repair': case 'startup':
      apply({ type: name, id }); break;
  }
});

app.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!session || busy) return;
  const form = event.target as HTMLFormElement;
  const data = new FormData(form, event.submitter);
  if (form.dataset.form === 'unlock') {
    apply({ type: 'unlock', id: form.dataset.id ?? '', code: String(data.get('code')) });
    return;
  }
  const proc = CHAPTERS[index].procs.find((p) => p.pid === Number(data.get('pid')));
  if (!proc) {
    ui.notice = 'そのPIDのプロセスはありません。通信の一覧や記録で番号を確かめてください。';
    render();
    return;
  }
  apply({ type: data.get('do') as 'kill' | 'suspend' | 'resume', id: proc.id });
});

document.addEventListener('keydown', (event) => {
  if (!session || busy || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  const tab = tabsFor(CHAPTERS[index])[Number(key) - 1];
  if (tab) openTab(tab[0]);
  else if (key === 'r') rebootWithSuspense();
  else if (key === 'h') hint();
  else if (key === 'u') rewind();
});

showTitle();
track('ghost', 'visit');
