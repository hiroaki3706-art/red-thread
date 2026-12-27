// 画面の切り替え、操作の受け付け、時間の進行。
import './style.css';
import { sfx, toggleMute } from '../audio';
import { addWork, buy, loadProfile, reward, saveProfile, type Profile, type UpgradeId } from './base/profile';
import { runCommand } from './console/run';
import { buildTrap, planError, randomPlan, type Plan, type Unit } from './duel/plan';
import { BUDGET, OFFLINE_DRAIN, REMOTE_COOLDOWN, REMOTE_USES, TIME_LIMIT, applyRemote, remoteBlocked, type RemoteOp } from './duel/rules';
import { generate } from './daily/generate';
import { loadDaily, markCleared, saveDaily, today } from './daily/record';
import { advance, applyEvent, documents, type LiveEvent, type LiveResult } from './live/behaviors';
import { decodeDesign, encodeDesign, isDesign, type Design } from './maker/code';
import { CHAT_MAX, CODE_LENGTH, formatTime, isDeviceAction, makeCode, normalizeCode, otherRole, type DeviceAction, type MatchKind, type Message, type Role } from './online/match';
import { connect, type Link } from './online/peer';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { dailyText, share } from './share';
import { ALL_STAGES, HARD_STAGES, STAGES } from './stages';
import type { Result, Stage } from './types';
import { homeHtml, lobbyHtml, type Lobby } from './ui/home';
import { builderHtml, type Builder, type Duel, type DuelMode } from './ui/duel';
import { baseHtml, makerHtml } from './ui/meta';
import { firstOf, modeOf, pageHtml, type DailyInfo, type OnlineInfo, type Reached, type Tab, type View } from './views';

const SAVE_KEYS: Record<keyof Reached, string> = { easy: 'virus-progress', hard: 'virus-progress-hard' };
/** 最後の章まで解いたか。到達した章の番号だけでは分からないので別に持つ */
const DONE_KEYS: Record<keyof Reached, string> = { easy: 'virus-done', hard: 'virus-done-hard' };
/** 3章だった試作版の記録。遊んだ人は第4章まで選べるようにする */
const OLD_SAVE_KEY = 'virus-stage';
const COUNTS: Record<keyof Reached, number> = { easy: STAGES.length, hard: HARD_STAGES.length };
const SEED_RANGE = 1_000_000_000;
const BOOT_MS = 1400;
const TICK_MS = 1000;
const COINS = { daily: 100, practice: 20, chapter: 30, work: 30, coop: 50 };
/** 対決の報酬 [コイン, トロフィー] */
const PRIZES: Record<'cpu' | 'online', { win: [number, number]; lose: [number, number] }> = {
  cpu: { win: [60, 30], lose: [10, -15] },
  online: { win: [80, 30], lose: [20, -15] },
};
const CONSOLE_LINES = 200;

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
let profile: Profile = loadProfile();

function updateProfile(next: Profile): void {
  profile = next;
  saveProfile(next);
}

type Screen =
  | { name: 'home'; notice: string }
  | { name: 'base' }
  | { name: 'maker'; notice: string }
  | { name: 'builder'; builder: Builder }
  | { name: 'lobby'; lobby: Lobby }
  | { name: 'game'; view: View };

let screen: Screen = { name: 'home', notice: '' };
let link: Link | null = null;
/** 接続をやり直した後に、古い接続の通知を無視する */
let session = 0;
let hosting = false;

// ---- 画面の中身を作る ----

const blankView = () => ({
  tab: 'procs' as Tab, selected: null, showHidden: false, hintsShown: 0, marks: new Set<string>(), checked: new Set<string>(),
  message: '', voice: '', overlay: 'greeting' as View['overlay'], timers: {}, elapsed: 0, console: [] as string[],
});

const viewOf = (stage: Stage, extra: Partial<View> = {}): View => ({
  ...blankView(), stage, daily: null, online: null, maker: null, duel: null, index: -1, reached, state: initialState(stage), ...extra,
});

const chapterView = (index: number): View => viewOf(ALL_STAGES[index], { index });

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
  return viewOf(stage, { daily });
}

function makerView(design: Design, testing: boolean): View {
  const { stage } = generate(design.seed, design.title || '名もなき感染', { parts: design.parts, decoys: design.decoys, live: design.live });
  const custom: Stage = {
    ...stage,
    brief: '誰かが作った感染です。正規ファイル一覧と照らし合わせて、すべて追い出してください。',
    greeting: design.greeting || stage.greeting,
    clear: '駆除完了。',
  };
  return viewOf(custom, { maker: { design, testing, code: encodeDesign(design), shared: '' } });
}

function onlineInfo(kind: MatchKind, host: boolean, role: Role | null): OnlineInfo {
  return { kind, host, role, chat: [], startedAt: Date.now(), myMs: null, error: '' };
}

const coopView = (host: boolean, seed: number, role: Role | null): View =>
  viewOf(generate(seed, '協力ミッション').stage, { online: onlineInfo('coop', host, role) });

function duelView(plan: Plan, mode: DuelMode, role: Duel['role'], limit: number, online: OnlineInfo | null): View {
  const { stage } = buildTrap(plan, '対決');
  const duel: Duel = {
    mode, role, limit, used: 0, cooldown: 0, result: null,
    remoteLeft: mode === 'online' ? REMOTE_USES - Math.min(profile.levels.wall, 2) : REMOTE_USES,
  };
  return viewOf(stage, {
    duel, online, overlay: null,
    message: role === 'defender' ? '解除を始めてください。まず怪しいプロセスを探しましょう。' : '相手が解除を始めました。',
  });
}

const emptyUnit = (): Unit => ({ name: 'svch0st.exe', folder: 'temp', persist: 'run', action: 'none', extras: [] });

function openBuilder(mode: DuelMode, waiting = false): void {
  clearPopups();
  const budget = BUDGET + profile.levels.power * 2;
  screen = { name: 'builder', builder: { plan: { seed: randomSeed(), units: [emptyUnit()] }, budget, error: '', ready: false, mode, waiting } };
}

/** 設計図を確定して、解除を始める */
function launch(builder: Builder): void {
  builder.error = planError(builder.plan, builder.budget);
  if (builder.error) return;
  if (builder.mode === 'local') {
    builder.ready = true;
    return;
  }
  link?.send({ t: 'plan', plan: builder.plan });
  // 制限時間は解除する側の設備で決まるので、知らせを待つまで仮の値で表示する
  show(duelView(builder.plan, 'online', 'attacker', TIME_LIMIT, onlineInfo('versus', hosting, null)));
}

function show(view: View): void {
  clearPopups();
  screen = { name: 'game', view };
}

function homeInfo(notice: string) {
  const day = today();
  const record = loadDaily(day.key);
  const done = (mode: keyof Reached) => ({ done: read(DONE_KEYS[mode]) ? COUNTS[mode] : reached[mode], total: COUNTS[mode] });
  return { number: day.number, streak: record.streak, cleared: record.cleared, easy: done('easy'), hard: done('hard'), profile, notice };
}

// ---- 描画 ----

/** 指を押している間に描き直すと、そのクリックが失われる */
let pressing = false;
let pending = false;

function render(): void {
  if (pressing) {
    pending = true;
    return;
  }
  // 相手の操作や時間で描き直しても、入力中の文字は残す
  const active = document.activeElement;
  const typing = active instanceof HTMLInputElement && active.type !== 'checkbox'
    ? { name: active.name, value: active.value } : null;
  const view = screen.name === 'game' ? screen.view : null;
  const depth = !view ? 0 : modeOf(view.index) === 'hard' ? 3 : view.index < 0 ? 2 : Math.floor(view.index / 2);
  document.body.dataset.depth = String(depth);
  document.body.dataset.screen = screen.name;
  app.innerHTML = screen.name === 'home' ? homeHtml(homeInfo(screen.notice))
    : screen.name === 'base' ? baseHtml(profile)
      : screen.name === 'maker' ? makerHtml(profile, screen.notice)
        : screen.name === 'builder' ? builderHtml(screen.builder)
        : screen.name === 'lobby' ? lobbyHtml(screen.lobby) : pageHtml(screen.view);
  if (typing) {
    const input = app.querySelector<HTMLInputElement>(`input[name="${typing.name}"]`);
    if (input) {
      input.value = typing.value;
      input.focus();
    }
  }
}

/** 毎秒変わる数字だけを書き換える */
function updateHud(view: View): void {
  const d = view.duel;
  if (!d) return;
  const text = (key: string, value: string) => {
    const el = app.querySelector(`[data-live="${key}"]`);
    if (el) el.textContent = value;
  };
  text('time', formatTime(Math.max(0, d.limit - d.used) * 1000));
  text('cooldown', String(d.cooldown));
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

function clearPopups(): void {
  document.querySelectorAll('.scam').forEach((el) => el.remove());
}

/** 偽の警告。本物そっくりのボタンを押すと被害が出る */
function scamPopup(): void {
  if (document.querySelectorAll('.scam').length >= 3) return;
  const el = document.createElement('div');
  el.className = 'scam window';
  const offset = document.querySelectorAll('.scam').length * 18;
  el.style.margin = `${offset}px 0 0 ${offset}px`;
  el.innerHTML = `<div class="titlebar"><span>⚠️ Windows セキュリティ警告</span><button data-scam="close" aria-label="閉じる">✕</button></div>
    <div class="window-body"><p><b>ウイルスが5件検出されました！</b><br>今すぐ下のボタンで駆除してください。</p><button data-scam="trap" class="primary">今すぐ駆除する</button></div>`;
  document.body.append(el);
  sfx.error();
}

// ---- クリアと勝敗 ----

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
    updateProfile(reward(profile, COINS.coop));
  } else if (view.maker) {
    const { code, testing } = view.maker;
    if (testing) updateProfile(addWork(profile, { code, title: view.stage.title }));
    else if (!profile.solved.includes(code)) updateProfile({ ...reward(profile, COINS.work), solved: [...profile.solved, code] });
  } else if (view.daily) {
    if (view.daily.practice) return updateProfile(reward(profile, COINS.practice));
    const before = loadDaily(today().key);
    const record = markCleared(before);
    saveDaily(record);
    if (!before.cleared) updateProfile(reward(profile, COINS.daily));
    view.daily.streak = record.streak;
    view.daily.cleared = true;
  } else {
    const mode = modeOf(view.index) as keyof Reached;
    const local = view.index - firstOf(mode);
    const fresh = local === reached[mode] && !read(DONE_KEYS[mode]);
    if (fresh) updateProfile(reward(profile, COINS.chapter));
    reached[mode] = Math.max(reached[mode], Math.min(COUNTS[mode] - 1, local + 1));
    write(SAVE_KEYS[mode], reached[mode]);
    if (local === COUNTS[mode] - 1) write(DONE_KEYS[mode], 1);
  }
}

/** 解除する側が勝敗を決めて、相手に知らせる */
function finishDuel(view: View, cleared: boolean, reason: string): void {
  const d = view.duel;
  if (!d || d.result) return;
  let gain = '';
  if (d.mode !== 'local') {
    const prize = PRIZES[d.mode][cleared === (d.role === 'defender') ? 'win' : 'lose'];
    const before = profile.trophies;
    updateProfile(reward(profile, ...prize));
    const diff = profile.trophies - before;
    gain = `🪙 +${prize[0]} 🏆 ${diff >= 0 ? '+' : ''}${diff}`;
  }
  d.result = { cleared, reason, gain };
  view.overlay = 'cleared';
  clearPopups();
  if (d.mode === 'online' && d.role === 'defender') link?.send({ t: 'result', cleared, reason });
  if (cleared === (d.role === 'defender')) sfx.morning();
  else sfx.bsod();
}

// ---- 端末の操作 ----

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
    if (view.duel) {
      // 仕掛けた側の画面では、解除する側からの結果を待つ
      if (view.duel.role === 'defender') finishDuel(view, false, result.message);
    } else {
      view.overlay = 'destroyed';
      countFail(view);
      clearPopups();
    }
    sfx.bsod();
    glitch();
  } else if (view.duel) {
    if (view.duel.role === 'defender') finishDuel(view, true, 'すべての仕掛けが取り除かれました。');
  } else {
    view.overlay = 'cleared';
    clearPopups();
    recordClear(view);
    sfx.morning();
  }
}

/** 端末の状態を変える操作 */
function operate(view: View, name: DeviceAction, id: string): void {
  // 壊れた後・クリア後は、やり直し以外を受け付けない（相手の操作が遅れて届くことがある）
  if (name !== 'restart' && (view.overlay === 'destroyed' || view.overlay === 'cleared')) return;
  if (view.duel && name === 'restart') return;
  const { stage, state } = view;
  switch (name) {
    case 'kill': apply(view, kill(stage, state, id), sfx.kill); break;
    case 'suspend':
    case 'resume': apply(view, setSuspended(stage, state, id, name === 'suspend'), sfx.freeze); break;
    case 'delete': apply(view, deleteFile(stage, state, id), sfx.shred); break;
    case 'repair': apply(view, repair(stage, state, id), sfx.shield); break;
    case 'startup': apply(view, toggleStartup(stage, state, id), sfx.shield); break;
    case 'network': apply(view, toggleNetwork(stage, state), sfx.shield); break;
    case 'reboot':
      bootScreen();
      apply(view, reboot(stage, state), sfx.boot);
      break;
    case 'restart': return restart(view);
  }
}

/** 同じ問題を最初から。増えたウイルスは元に戻し、ヒントを見た回数は残す */
function restart(view: View): void {
  clearPopups();
  const stage: Stage = {
    ...view.stage,
    files: view.stage.files.filter((f) => !f.id.includes('-copy')),
    procs: view.stage.procs.filter((p) => !p.id.includes('-copy')),
  };
  Object.assign(view, {
    ...blankView(), overlay: null, stage, state: initialState(stage),
    hintsShown: view.daily || view.maker ? view.hintsShown : 0,
    marks: view.online ? view.marks : new Set<string>(),
  });
}

/** 協力ではホストが順番を決め、二人の端末に同じ順で適用する */
function request(view: View, name: DeviceAction, id: string): void {
  if (view.online?.kind === 'coop') {
    if (view.online.role !== 'operator' && !view.online.host) return;
    if (view.online.error) return;
    if (!view.online.host) return link?.send({ t: 'request', name, id });
    link?.send({ t: 'apply', name, id });
  }
  if (view.duel) {
    if (view.duel.role !== 'defender' || view.duel.result) return;
    if (view.duel.mode === 'online') link?.send({ t: 'apply', name, id });
  }
  operate(view, name, id);
}

/** 時間や遠隔操作で起きたことを画面に反映する */
function settle(view: View, result: LiveResult): void {
  view.stage = result.stage;
  view.state = result.state;
  if (result.message) view.message = result.message;
  if (result.destroyed) {
    if (view.duel) {
      if (view.duel.role === 'defender') finishDuel(view, false, result.message);
    } else {
      view.overlay = 'destroyed';
      countFail(view);
      clearPopups();
    }
    sfx.bsod();
  } else if (result.message) sfx.whisper();
  glitch();
}

/** 仕掛けた側の遠隔操作。解除する側の端末で実行する */
function runRemote(view: View, op: RemoteOp): void {
  if (!view.duel || view.duel.result) return;
  if (op === 'popup' && !remoteBlocked(view.stage, view.state) && view.duel.role === 'defender') scamPopup();
  settle(view, applyRemote(view.stage, view.state, op));
}

function typeCommand(view: View, line: string): void {
  if (line.trim().toLowerCase() === 'cls') {
    view.console = [];
    return;
  }
  const result = runCommand(view.stage, view.state, line, { inspect: view.online?.role !== 'operator' });
  const out = [`C:\\Users\\night> ${line}`, ...result.output];
  if (result.action) {
    const before = view.state;
    const readOnly = view.online?.role === 'analyst' || view.duel?.role === 'attacker';
    if (readOnly) out.push('アクセスが拒否されました。この画面からは操作できません。');
    else {
      request(view, result.action.name, result.action.id);
      // 協力の相手（ホスト）に頼んだ場合は、結果が後から届く
      out.push(view.state === before && view.online && !view.online.host && view.online.kind === 'coop' ? '実行を依頼しました。' : view.message);
    }
  }
  view.console = [...view.console, ...out, ''].slice(-CONSOLE_LINES);
}

// ---- 時間の進行 ----

function liveEvent(view: View, event: LiveEvent): void {
  if (event.name === 'popup') {
    if (view.duel?.role !== 'attacker') scamPopup();
    return;
  }
  settle(view, applyEvent(view.stage, view.state, event));
}

function tick(): void {
  if (screen.name !== 'game' || document.hidden) return;
  const view = screen.view;
  if (view.overlay || view.online?.error) return;
  view.elapsed++;
  const before = `${view.message}|${view.stage.procs.length}|${view.state.encrypted}|${view.duel?.cooldown === 0}`;
  const d = view.duel;
  // 協力ではホスト、対決では解除する側だけが時間を進め、起きたことを相手に伝える
  const leads = d ? d.role === 'defender' : !view.online || view.online.host;
  if (leads) {
    const step = advance(view.stage, view.state, view.timers, 1);
    view.timers = step.timers;
    step.events.forEach((e) => {
      if (view.online) link?.send({ t: 'live', name: e.name, id: e.id });
      liveEvent(view, e);
    });
  }
  if (d && !d.result) {
    d.used += view.state.online ? 1 : OFFLINE_DRAIN;
    d.cooldown = Math.max(0, d.cooldown - 1);
    if (d.role === 'defender' && d.used >= d.limit) finishDuel(view, false, '時間切れです。解除が間に合いませんでした。');
    updateHud(view);
  }
  if (view.overlay || before !== `${view.message}|${view.stage.procs.length}|${view.state.encrypted}|${view.duel?.cooldown === 0}`) render();
}

// ---- 移動と通信 ----

function toggle(set: Set<string>, id: string): void {
  if (!set.delete(id)) set.add(id);
}

function leave(): void {
  session++;
  link?.close();
  link = null;
  clearPopups();
}

function goHome(notice = ''): void {
  leave();
  screen = { name: 'home', notice };
  history.replaceState(null, '', location.pathname + location.search);
}

function startMatch(kind: MatchKind, guestRole: Role | null): void {
  const seed = randomSeed();
  link?.send({ t: 'start', kind, seed, guestRole });
  show(coopView(true, seed, guestRole ? otherRole(guestRole) : null));
}

function receive(message: Message, host: boolean): void {
  if (message.t === 'swap') return openBuilder('online', true);
  if (message.t === 'start') {
    if (!host && message.kind === 'coop') show(coopView(false, message.seed, message.guestRole));
    return;
  }
  // 対決：設計図が届いたら、自分は解除する側
  if (message.t === 'plan') {
    const limit = TIME_LIMIT + profile.levels.cooling * 30;
    link?.send({ t: 'limit', seconds: limit });
    show(duelView(message.plan, 'online', 'defender', limit, onlineInfo('versus', host, null)));
    return;
  }
  if (screen.name !== 'game') return;
  const view = screen.view;
  const online = view.online;
  if (!online) return;
  const attacking = view.duel?.role === 'attacker';
  const defending = view.duel?.role === 'defender';
  if (message.t === 'request') {
    // 操作できるのは操作担当だけ
    if (host && online.kind === 'coop' && online.role === 'analyst') request(view, message.name, message.id);
  } else if (message.t === 'apply') {
    if (attacking || (!host && online.kind === 'coop')) operate(view, message.name, message.id);
  } else if (message.t === 'live') {
    if (attacking || (!host && online.kind === 'coop')) liveEvent(view, { name: message.name, id: message.id });
  } else if (message.t === 'mark') toggle(view.marks, message.id);
  else if (message.t === 'chat') {
    online.chat.push({ mine: false, text: message.text.slice(0, CHAT_MAX) });
    sfx.shield();
  } else if (message.t === 'limit') {
    if (attacking && view.duel) view.duel.limit = message.seconds;
  } else if (message.t === 'remote') {
    if (!defending || remoteBlocked(view.stage, view.state)) return;
    link?.send({ t: 'remoted', op: message.op });
    runRemote(view, message.op);
  } else if (message.t === 'remoted') {
    if (attacking) runRemote(view, message.op);
  } else if (message.t === 'result') {
    if (attacking) finishDuel(view, message.cleared, message.reason);
  }
}

async function openRoom(kind: MatchKind, code: string, host: boolean): Promise<void> {
  leave();
  const mine = session;
  hosting = host;
  const lobby: Lobby = { kind, step: host ? 'waiting' : 'joining', code, error: '' };
  screen = { name: 'lobby', lobby };
  render();
  const fail = (text: string) => {
    if (mine !== session) return;
    if (screen.name === 'game' && screen.view.online) screen.view.online.error = text;
    else if (screen.name === 'builder') screen = { name: 'home', notice: text };
    else screen = { name: 'lobby', lobby: { ...lobby, step: 'choose', error: text } };
    render();
  };
  try {
    const opened = await connect(code, host, {
      onOpen: () => {
        if (mine !== session) return;
        if (kind === 'versus') openBuilder('online', !host);
        else if (host) startMatch(kind, 'analyst');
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

function copyWork(code: string): void {
  const url = `${location.origin}${location.pathname}#s=${code}`;
  const done = (text: string) => {
    if (screen.name === 'game' && screen.view.maker) screen.view.maker.shared = text;
    if (screen.name === 'maker') screen.notice = text;
    render();
  };
  navigator.clipboard.writeText(url).then(() => done('URLをコピーしました。友だちに送ってください。'), () => {
    window.prompt('コピーできませんでした。下のURLを選んでコピーしてください', url);
    done('');
  });
}

/** どの画面からでも使う移動。処理した場合は true */
function navigate(name: string, id: string): boolean {
  switch (name) {
    case 'home': goHome(); return true;
    case 'daily': leave(); show(dailyView()); return true;
    case 'practice': leave(); show(dailyView(randomSeed())); return true;
    case 'story': {
      const mode = id as keyof Reached;
      show(chapterView(firstOf(mode) + reached[mode]));
      return true;
    }
    case 'jump': show(chapterView(Number(id))); return true;
    case 'lobby': screen = { name: 'lobby', lobby: { kind: id as MatchKind, step: 'choose', code: '', error: '' } }; return true;
    case 'base': leave(); screen = { name: 'base' }; return true;
    case 'maker': leave(); screen = { name: 'maker', notice: '' }; return true;
    case 'cpu': leave(); show(duelView(randomPlan(randomSeed(), BUDGET), 'cpu', 'defender', TIME_LIMIT + profile.levels.cooling * 30, null)); return true;
    case 'local': leave(); openBuilder('local'); return true;
    case 'handover':
      if (screen.name === 'builder') show(duelView(screen.builder.plan, 'local', 'defender', TIME_LIMIT, null));
      return true;
    case 'launch':
      if (screen.name === 'builder') launch(screen.builder);
      return true;
    case 'unit-add':
      if (screen.name === 'builder') screen.builder.plan.units.push({ ...emptyUnit(), folder: 'appdata', name: 'chrome_update.exe' });
      return true;
    case 'unit-remove':
      if (screen.name === 'builder') screen.builder.plan.units.splice(Number(id), 1);
      return true;
    case 'buy': updateProfile(buy(profile, id as UpgradeId)); return true;
    case 'play-work': {
      const design = decodeDesign(id);
      if (design) show(makerView(design, false));
      return true;
    }
    case 'copy-work': copyWork(id); return true;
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
    case 'remote':
      if (!view.duel || view.duel.role !== 'attacker' || view.duel.remoteLeft <= 0 || view.duel.cooldown > 0) return;
      view.duel.remoteLeft--;
      view.duel.cooldown = REMOTE_COOLDOWN * (profile.levels.wall >= 3 ? 2 : 1);
      link?.send({ t: 'remote', op: id as RemoteOp });
      return;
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
      return;
    case 'again': {
      const d = view.duel;
      if (d) {
        if (d.mode === 'cpu') navigate('cpu', '');
        else if (d.mode === 'local') openBuilder('local');
        else {
          // 役を交代：解除した人が次は仕掛ける
          link?.send({ t: 'swap' });
          openBuilder('online');
        }
        return;
      }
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

function submitMaker(data: FormData): void {
  const design: unknown = {
    parts: data.getAll('parts'), decoys: Number(data.get('decoys')), seed: randomSeed(),
    title: String(data.get('title') ?? '').trim(), greeting: String(data.get('greeting') ?? '').trim(), live: data.get('live') === 'on',
  };
  if (isDesign(design)) return show(makerView(design, true));
  // フォームの入力は残したいので、説明だけ差し込む
  const error = app.querySelector('.error');
  if (error) error.textContent = '仕掛けは1〜4個選んでください。';
}

app.addEventListener('pointerdown', () => { pressing = true; });
const release = () => window.setTimeout(() => {
  pressing = false;
  if (pending) {
    pending = false;
    render();
  }
}, 0);
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el?.dataset.act) return;
  const name = el.dataset.act;
  pressing = false;
  act(name, el.dataset.id ?? '');
  render();
  if (name === 'open') document.querySelector('aside')?.scrollIntoView({ block: 'nearest' });
  if (['home', 'jump', 'daily', 'practice', 'story', 'lobby', 'again', 'base', 'maker', 'cpu', 'local', 'handover', 'launch', 'play-work'].includes(name)) window.scrollTo(0, 0);
});

document.body.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-scam]');
  if (!el) return;
  el.closest('.scam')?.remove();
  if (el.dataset.scam !== 'trap' || screen.name !== 'game') return;
  const view = screen.view;
  if (view.duel) {
    // 偽のボタンを押すと、書類が1つ暗号化される
    if (view.state.encrypted < documents(view.stage).length) {
      view.state = { ...view.state, encrypted: view.state.encrypted + 1 };
    }
    view.message = 'それは偽の警告でした。書類が1つ暗号化されました。';
    if (view.state.encrypted >= documents(view.stage).length) finishDuel(view, false, '書類がすべて暗号化されました。');
  } else {
    view.state = { ...view.state, turns: view.state.turns + 1, log: [...view.state.log, '偽の警告のボタンが押されました'] };
    view.message = 'それは偽の警告でした。本物の警告は、押させるためのボタンを出しません（手数+1）。';
  }
  sfx.bsod();
  glitch();
  render();
});

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  const data = new FormData(form);
  if (form.hasAttribute('data-maker')) {
    submitMaker(data);
    if (screen.name === 'game') {
      render();
      window.scrollTo(0, 0);
    }
    return;
  }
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
  if (screen.name === 'builder' && select.dataset.unit !== undefined) {
    const unit = screen.builder.plan.units[Number(select.dataset.unit)];
    if (select instanceof HTMLSelectElement && select.dataset.field) Object.assign(unit, { [select.dataset.field]: select.value });
    else if (select instanceof HTMLInputElement && select.dataset.extra) {
      const extra = select.dataset.extra as Unit['extras'][number];
      unit.extras = select.checked ? [...unit.extras, extra] : unit.extras.filter((e) => e !== extra);
    }
    screen.builder.error = '';
    return render();
  }
  if (!(select instanceof HTMLSelectElement) || !select.hasAttribute('data-chapter')) return;
  show(chapterView(Number(select.value)));
  render();
});

/** 友だちから届いたURLを開く */
function openFromUrl(): void {
  if (location.hash === '#daily') return show(dailyView());
  if (!location.hash.startsWith('#s=')) return;
  const design = decodeDesign(location.hash.slice(3));
  if (design) show(makerView(design, false));
  else goHome('この問題のURLは壊れています。送ってくれた人に、もう一度コピーしてもらってください。');
}

window.addEventListener('hashchange', () => {
  openFromUrl();
  render();
});
window.setInterval(tick, TICK_MS);
openFromUrl();
render();
