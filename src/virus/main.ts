// 画面の切り替えと操作の受け付け。
import './style.css';
import { sfx, toggleMute } from '../audio';
import { generate } from './daily/generate';
import { loadDaily, markCleared, saveDaily, today } from './daily/record';
import { CHAT_MAX, CODE_LENGTH, isDeviceAction, makeCode, normalizeCode, otherRole, progress, type DeviceAction, type MatchKind, type Message, type Role } from './online/match';
import { connect, type Link } from './online/peer';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { dailyText, share } from './share';
import { ALL_STAGES, HARD_STAGES, STAGES } from './stages';
import type { Result } from './types';
import { homeHtml, lobbyHtml, type Lobby } from './ui/home';
import { firstOf, modeOf, pageHtml, type DailyInfo, type OnlineInfo, type Reached, type Tab, type View } from './views';

const SAVE_KEYS: Record<keyof Reached, string> = { easy: 'virus-progress', hard: 'virus-progress-hard' };
/** 最後の章まで解いたか。到達した章の番号だけでは分からないので別に持つ */
const DONE_KEYS: Record<keyof Reached, string> = { easy: 'virus-done', hard: 'virus-done-hard' };
/** 3章だった試作版の記録。遊んだ人は第4章まで選べるようにする */
const OLD_SAVE_KEY = 'virus-stage';
const COUNTS: Record<keyof Reached, number> = { easy: STAGES.length, hard: HARD_STAGES.length };
const SEED_RANGE = 1_000_000_000;
const BOOT_MS = 1400;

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
const randomSeed = () => Math.floor(Math.random() * SEED_RANGE);

function savedReached(): Reached {
  const easy = read(SAVE_KEYS.easy) ?? (read(OLD_SAVE_KEY) === '2' ? '3' : '0');
  return { easy: clampTo(easy, COUNTS.easy), hard: clampTo(read(SAVE_KEYS.hard), COUNTS.hard) };
}

const reached = savedReached();

type Screen =
  | { name: 'home' }
  | { name: 'lobby'; lobby: Lobby }
  | { name: 'game'; view: View };

let screen: Screen = { name: 'home' };
let link: Link | null = null;
/** 接続をやり直した後に、古い接続の通知を無視する */
let session = 0;

const blankView = () => ({
  tab: 'procs' as Tab, selected: null, showHidden: false, hintsShown: 0, marks: new Set<string>(), checked: new Set<string>(),
  message: '', voice: '', overlay: 'greeting' as const,
});

function chapterView(index: number): View {
  const stage = ALL_STAGES[index];
  return { ...blankView(), stage, daily: null, online: null, index, reached, state: initialState(stage) };
}

/** seed を渡すと練習問題、省くと本日の問題 */
function dailyView(seed?: number): View {
  const day = today();
  const practice = seed !== undefined;
  const { stage, par, solution } = generate(seed ?? day.seed, practice ? '練習問題' : `本日の感染 ${day.key}`);
  const record = loadDaily(day.key);
  const daily: DailyInfo = {
    practice, par, solution, number: day.number, streak: record.streak, cleared: record.cleared,
    fails: practice ? 0 : record.fails, shared: '', peeked: false,
  };
  return { ...blankView(), stage, daily, online: null, index: -1, reached, state: initialState(stage) };
}

function matchView(kind: MatchKind, host: boolean, seed: number, role: Role | null): View {
  const { stage } = generate(seed, kind === 'coop' ? '協力ミッション' : '対戦');
  const online: OnlineInfo = {
    kind, host, role, chat: [], startedAt: Date.now(), myMs: null, error: '',
    rival: { done: 0, total: 0, turns: 0, broke: false, ms: null },
  };
  return { ...blankView(), stage, daily: null, online, index: -1, reached, state: initialState(stage) };
}

/** 同じ問題を最初から。ヒントを見た回数や相手とのやりとりは残す */
function restart(view: View): View {
  return {
    ...view, ...blankView(), overlay: null, hintsShown: view.daily ? view.hintsShown : 0,
    marks: view.online ? view.marks : new Set<string>(), state: initialState(view.stage),
  };
}

function homeInfo() {
  const day = today();
  const record = loadDaily(day.key);
  const done = (mode: keyof Reached) => ({ done: read(DONE_KEYS[mode]) ? COUNTS[mode] : reached[mode], total: COUNTS[mode] });
  return { number: day.number, streak: record.streak, cleared: record.cleared, easy: done('easy'), hard: done('hard') };
}

function render(): void {
  // 相手の操作で描き直しても、入力中の文字は残す
  const active = document.activeElement;
  const typing = active instanceof HTMLInputElement && active.type !== 'checkbox'
    ? { name: active.name, value: active.value } : null;
  const depth = screen.name !== 'game' ? 0
    : modeOf(screen.view.index) === 'hard' ? 3 : screen.view.index < 0 ? 2 : Math.floor(screen.view.index / 2);
  document.body.dataset.depth = String(depth);
  document.body.dataset.screen = screen.name;
  app.innerHTML = screen.name === 'home' ? homeHtml(homeInfo())
    : screen.name === 'lobby' ? lobbyHtml(screen.lobby) : pageHtml(screen.view);
  if (typing) {
    const input = app.querySelector<HTMLInputElement>(`input[name="${typing.name}"]`);
    if (input) {
      input.value = typing.value;
      input.focus();
    }
  }
}

function glitch(): void {
  document.body.classList.remove('glitch');
  void document.body.offsetWidth;
  document.body.classList.add('glitch');
}

/** 再起動の間だけ黒い画面を重ねる。操作は下の画面がそのまま受ける */
function bootScreen(): void {
  document.querySelector('.booting')?.remove();
  const el = document.createElement('div');
  el.className = 'booting';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<p>再起動しています…</p><div class="spinner"></div>';
  document.body.append(el);
  window.setTimeout(() => el.remove(), BOOT_MS);
}

function countFail(view: View): void {
  if (!view.daily || view.daily.practice) return;
  const record = loadDaily(today().key);
  record.fails++;
  saveDaily(record);
  view.daily.fails = record.fails;
}

function recordClear(view: View): void {
  if (view.online) {
    view.online.myMs = Date.now() - view.online.startedAt;
    if (view.online.kind === 'versus') link?.send({ t: 'cleared', ms: view.online.myMs, turns: view.state.turns });
    return;
  }
  if (view.daily) {
    if (view.daily.practice) return;
    const record = markCleared(loadDaily(today().key));
    saveDaily(record);
    view.daily.streak = record.streak;
    view.daily.cleared = true;
    return;
  }
  const mode = modeOf(view.index) as keyof Reached;
  const local = view.index - firstOf(mode);
  reached[mode] = Math.max(reached[mode], Math.min(COUNTS[mode] - 1, local + 1));
  write(SAVE_KEYS[mode], reached[mode]);
  if (local === COUNTS[mode] - 1) write(DONE_KEYS[mode], 1);
}

function apply(view: View, result: Result, sound: () => void = () => {}): void {
  view.state = result.state;
  view.message = result.message;
  view.voice = '';
  if (result.outcome === 'ok') sound();
  else if (result.outcome === 'refused') sfx.error();
  else if (result.outcome === 'revived') {
    view.voice = view.stage.taunt;
    sfx.error();
    sfx.whisper();
    glitch();
  } else if (result.outcome === 'destroyed') {
    view.overlay = 'destroyed';
    countFail(view);
    sfx.bsod();
    glitch();
  } else {
    view.overlay = 'cleared';
    recordClear(view);
    sfx.morning();
  }
}

/** 端末の状態を変える操作 */
function operate(view: View, name: DeviceAction, id: string): void {
  // 壊れた後・クリア後は、やり直し以外を受け付けない（相手の操作が遅れて届くことがある）
  if (name !== 'restart' && (view.overlay === 'destroyed' || view.overlay === 'cleared')) return;
  const { stage, state } = view;
  switch (name) {
    case 'kill': return apply(view, kill(stage, state, id), sfx.kill);
    case 'suspend':
    case 'resume': return apply(view, setSuspended(stage, state, id, name === 'suspend'), sfx.freeze);
    case 'delete': return apply(view, deleteFile(stage, state, id), sfx.shred);
    case 'repair': return apply(view, repair(stage, state, id), sfx.shield);
    case 'startup': return apply(view, toggleStartup(stage, state, id), sfx.shield);
    case 'network': return apply(view, toggleNetwork(stage, state), sfx.shield);
    case 'reboot':
      bootScreen();
      return apply(view, reboot(stage, state), sfx.boot);
    case 'restart':
      if (screen.name === 'game') screen.view = restart(view);
      return;
  }
}

function sendProgress(): void {
  if (screen.name !== 'game' || screen.view.online?.kind !== 'versus') return;
  const { stage, state, overlay } = screen.view;
  link?.send({ t: 'progress', ...progress(stage, state), turns: state.turns, broke: overlay === 'destroyed' });
}

/** 協力ではホストが順番を決め、二人の端末に同じ順で適用する */
function request(view: View, name: DeviceAction, id: string): void {
  if (view.online?.kind === 'coop') {
    if (view.online.role !== 'operator' && !view.online.host) return;
    if (view.online.error) return;
    if (!view.online.host) return link?.send({ t: 'request', name, id });
    link?.send({ t: 'apply', name, id });
  }
  operate(view, name, id);
  sendProgress();
}

function toggle(set: Set<string>, id: string): void {
  if (!set.delete(id)) set.add(id);
}

function leave(): void {
  session++;
  link?.close();
  link = null;
}

function goHome(): void {
  leave();
  screen = { name: 'home' };
  history.replaceState(null, '', location.pathname + location.search);
}

function startMatch(kind: MatchKind, guestRole: Role | null): void {
  const seed = randomSeed();
  link?.send({ t: 'start', kind, seed, guestRole });
  screen = { name: 'game', view: matchView(kind, true, seed, guestRole ? otherRole(guestRole) : null) };
}

function receive(message: Message, host: boolean): void {
  if (message.t === 'start') {
    if (host) return;
    screen = { name: 'game', view: matchView(message.kind, false, message.seed, message.guestRole) };
    return;
  }
  if (screen.name !== 'game' || !screen.view.online) return;
  const view = screen.view;
  const online = screen.view.online;
  if (message.t === 'request') {
    // 操作できるのは操作担当だけ
    if (host && online.kind === 'coop' && online.role === 'analyst') request(view, message.name, message.id);
  } else if (message.t === 'apply') {
    if (!host && online.kind === 'coop') operate(view, message.name, message.id);
  } else if (message.t === 'mark') toggle(view.marks, message.id);
  else if (message.t === 'chat') {
    online.chat.push({ mine: false, text: message.text.slice(0, CHAT_MAX) });
    sfx.shield();
  } else if (message.t === 'progress') Object.assign(online.rival, { done: message.done, total: message.total, turns: message.turns, broke: message.broke });
  else if (message.t === 'cleared') {
    Object.assign(online.rival, { ms: message.ms, turns: message.turns, done: online.rival.total });
    if (online.myMs === null) view.message = '相手が先にクリアしました。最後まで駆除できます。';
  }
}

async function openRoom(kind: MatchKind, code: string, host: boolean): Promise<void> {
  leave();
  const mine = session;
  const lobby: Lobby = { kind, step: host ? 'waiting' : 'joining', code, error: '' };
  screen = { name: 'lobby', lobby };
  render();
  const fail = (text: string) => {
    if (mine !== session) return;
    if (screen.name === 'game' && screen.view.online) screen.view.online.error = text;
    else screen = { name: 'lobby', lobby: { ...lobby, step: 'choose', error: text } };
    render();
  };
  try {
    const opened = await connect(code, host, {
      onOpen: () => {
        if (mine !== session) return;
        if (host) startMatch(kind, kind === 'coop' ? 'analyst' : null);
        render();
      },
      onMessage: (message) => {
        if (mine !== session) return;
        receive(message, host);
        render();
      },
      onError: fail,
    });
    if (mine !== session) return opened.close();
    link = opened;
  } catch (error) {
    console.warn('Could not start the connection', error);
    fail('通信の部品を読み込めませんでした。通信状態を確かめて、ページを再読み込みしてください。');
  }
}

function shareDaily(view: View): void {
  const { daily, state, hintsShown } = view;
  if (!daily) return;
  const text = dailyText({
    number: daily.number, par: daily.par, fails: daily.fails, streak: daily.streak, peeked: daily.peeked,
    turns: state.turns, reboots: state.reboots, hints: hintsShown,
  });
  void share(text).then((message) => {
    daily.shared = message;
    render();
  });
}

/** どの画面からでも使う移動。処理した場合は true */
function navigate(name: string, id: string): boolean {
  switch (name) {
    case 'home': goHome(); return true;
    case 'daily': leave(); screen = { name: 'game', view: dailyView() }; return true;
    case 'practice': leave(); screen = { name: 'game', view: dailyView(randomSeed()) }; return true;
    case 'story': {
      const mode = id as keyof Reached;
      screen = { name: 'game', view: chapterView(firstOf(mode) + reached[mode]) };
      return true;
    }
    case 'jump': screen = { name: 'game', view: chapterView(Number(id)) }; return true;
    case 'lobby': screen = { name: 'lobby', lobby: { kind: id as MatchKind, step: 'choose', code: '', error: '' } }; return true;
    case 'host':
      if (screen.name === 'lobby') void openRoom(screen.lobby.kind, makeCode(Math.random), true);
      return true;
    case 'copy-code':
      void navigator.clipboard.writeText(id).catch(() => window.prompt('この合言葉を相手に伝えてください', id));
      return true;
    case 'mute': toggleMute(); return true;
    default: return false;
  }
}

function act(name: string, id: string): void {
  if (navigate(name, id) || screen.name !== 'game') return;
  const view = screen.view;
  if (isDeviceAction(name)) return request(view, name, id);
  switch (name) {
    case 'tab': view.tab = id as Tab; return;
    case 'open': view.selected = id; return;
    case 'check': view.checked.add(id); return;
    case 'mark':
      toggle(view.marks, id);
      if (view.online?.kind === 'coop') link?.send({ t: 'mark', id });
      return;
    case 'hidden': view.showHidden = !view.showHidden; return;
    case 'hint': view.hintsShown++; return;
    case 'peek':
      if (view.daily) view.daily.peeked = true;
      return;
    case 'begin':
      view.overlay = null;
      sfx.whisper();
      sendProgress();
      return;
    case 'again': {
      const { online } = view;
      if (!online?.host || online.error) return;
      // 協力では担当を入れ替える
      return startMatch(online.kind, online.role);
    }
    case 'share': return shareDaily(view);
    case 'close': view.overlay = null; return;
  }
}

/** 一覧に出ないプロセスは PID を指定して操作する */
function operatePid(view: View, pid: number, op: DeviceAction): void {
  const proc = view.stage.procs.find((p) => p.pid === pid);
  if (!proc || view.state.procs[proc.id] === 'stopped') {
    view.message = 'その PID のプロセスはありません。通信モニタの番号を確かめてください。';
    sfx.error();
    return;
  }
  request(view, op, proc.id);
}

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el?.dataset.act) return;
  const name = el.dataset.act;
  act(name, el.dataset.id ?? '');
  render();
  if (name === 'open') document.querySelector('aside')?.scrollIntoView({ block: 'nearest' });
  if (['home', 'jump', 'daily', 'practice', 'story', 'lobby', 'again'].includes(name)) window.scrollTo(0, 0);
});

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  const data = new FormData(form);
  if (form.hasAttribute('data-join')) {
    const code = normalizeCode(String(data.get('code') ?? ''));
    if (screen.name !== 'lobby') return;
    if (code.length < CODE_LENGTH) {
      screen.lobby.error = `合言葉は${CODE_LENGTH}文字です。相手の画面をもう一度確かめてください。`;
      return render();
    }
    void openRoom(screen.lobby.kind, code, false);
    return;
  }
  if (screen.name !== 'game') return;
  const view = screen.view;
  if (form.hasAttribute('data-chat')) {
    const input = form.querySelector('input') as HTMLInputElement;
    const text = input.value.trim().slice(0, CHAT_MAX);
    if (!text || !view.online) return;
    link?.send({ t: 'chat', text });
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

app.addEventListener('change', (ev) => {
  const select = ev.target as HTMLElement;
  if (!(select instanceof HTMLSelectElement)) return;
  screen = { name: 'game', view: chapterView(Number(select.value)) };
  render();
});

if (location.hash === '#daily') screen = { name: 'game', view: dailyView() };
render();
