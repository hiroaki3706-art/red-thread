// 画面の切り替え、操作の受け付け、時間の進行。
import './style.css';
import { sfx, toggleMute } from '../audio';
import { track } from '../metrics';
import { addWork, buy, loadProfile, reward, saveProfile, type Profile } from './base/profile';
import { runCommand } from './console/run';
import { generate } from './daily/generate';
import { loadDaily, markCleared, saveDaily, today } from './daily/record';
import { advance, applyEvent, type LiveEvent, type LiveResult } from './live/behaviors';
import { cpuMove } from './heist/cpu';
import { points, rankDefense, rankName, rankOf } from './heist/ranks';
import { advance as advanceLesson, startTutorial } from './heist/tutorial';
import { NO_DEFENSE, applyDefense, asDefense, createHeist, play, sideOf, step, type DefenseId, type Move, type Side } from './heist/engine';
import { decodeDesign, encodeDesign, type Design } from './maker/code';
import { buildCustom, customError, decodeCustom, encodeCustom, isCustom, newApp, newCustom, newItem, type Custom } from './maker/custom';
import { CHAT_MAX, CODE_LENGTH, isDeviceAction, makeCode, normalizeCode, otherRole, type DeviceAction, type MatchKind, type Message, type Role } from './online/match';
import { connect, type Link } from './online/peer';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { dailyText, share } from './share';
import { ALL_STAGES, HARD_STAGES, STAGES } from './stages';
import type { Result, Stage } from './types';
import { homeHtml, lobbyHtml, type Lobby } from './ui/home';
import { enableDrag } from './ui/desktop';
import { editorHtml } from './ui/editor';
import { heistHtml, type HeistView } from './ui/heist';
import { baseHtml } from './ui/meta';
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
/** 攻防戦の報酬 [コイン, トロフィー] */
const PRIZES: Record<'cpu' | 'online', { win: number; lose: number }> = {
  cpu: { win: 60, lose: 10 },
  online: { win: 80, lose: 20 },
};
const DRAFT_KEY = 'virus-draft';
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
  | { name: 'heist'; heist: HeistView }
  | { name: 'lobby'; lobby: Lobby }
  | { name: 'game'; view: View };

let screen: Screen = { name: 'home', notice: '' };
let link: Link | null = null;
/** 接続をやり直した後に、古い接続の通知を無視する */
let session = 0;

// ---- 画面の中身を作る ----

const blankView = () => ({
  tab: 'procs' as Tab, selected: null, showHidden: false, hintsShown: 0, marks: new Set<string>(), checked: new Set<string>(),
  message: '', voice: '', overlay: 'greeting' as View['overlay'], timers: {}, elapsed: 0, console: [] as string[],
});

const viewOf = (stage: Stage, extra: Partial<View> = {}): View => ({
  ...blankView(), stage, daily: null, online: null, maker: null, windows: ['procs'], positions: {}, index: -1, reached, state: initialState(stage), ...extra,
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

function customView(custom: Custom, testing: boolean): View {
  return viewOf(buildCustom(custom), { maker: { design: null, testing, code: encodeCustom(custom), shared: '' } });
}

/** 配られたコードは、今の形式（自作）か、以前の形式（仕掛けを選ぶ）のどちらか */
function sharedView(code: string): View | null {
  const custom = decodeCustom(code);
  if (custom) return customView(custom, false);
  const design = decodeDesign(code);
  return design ? makerView(design, false) : null;
}

function loadDraft(): Custom {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (isCustom(value)) return value;
  } catch {
    // 壊れた下書きは作り直す
  }
  return newCustom(randomSeed());
}

let draft = loadDraft();

function saveDraft(): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch (error) {
    console.warn('Could not save the draft', error);
  }
}

/** data-edit の場所（例 items.0.name）に値を書く */
function editDraft(path: string, value: string | number | boolean): void {
  const keys = path.split('.');
  const last = keys.pop() as string;
  let target = draft as unknown as Record<string, unknown>;
  for (const key of keys) target = target[key] as Record<string, unknown>;
  target[last] = typeof target[last] === 'number' ? Number(value) : value;
  saveDraft();
}

function removeFromDraft(path: string): void {
  const [key, raw] = path.split('.');
  const index = Number(raw);
  if (key === 'items') {
    // 番号で指している相手がずれないように直す
    const shift = (n: number) => (n === index ? -1 : n > index ? n - 1 : n);
    draft.items = draft.items.filter((_, i) => i !== index).map((x) => ({ ...x, partner: shift(x.partner), restores: shift(x.restores) }));
  } else if (key === 'apps') draft.apps.splice(index, 1);
  else draft.notes.splice(index, 1);
  saveDraft();
}

// ---- 情報の攻防戦 ----

function startHeist(side: Side, cpu: boolean, host: boolean): void {
  clearPopups();
  // CPU戦の守りは、自分ならマイPC、相手ならランクの強さ。対人戦は、準備ができた時点で反映する
  const rank = rankOf(profile.trophies);
  const defense = !cpu ? NO_DEFENSE : side === 'defender' ? profile.levels : rankDefense(rank);
  // 対人戦の役の交代では、前の試合で分かった相手のランクを引き継ぐ
  const rivalPoints = cpu ? rank.min : screen.name === 'heist' ? screen.heist.rivalPoints : 0;
  screen = { name: 'heist', heist: { state: createHeist(defense), side, cpu, host, error: '', disguise: 0, gain: '', lost: '', ready: false, rivalReady: cpu, rivalPoints, lesson: null } };
  sendHeist();
  sfx.whisper();
}

function startLesson(side: Side): void {
  leave();
  const { heist, lesson } = startTutorial(side);
  screen = { name: 'heist', heist: { state: heist, side, cpu: true, host: false, error: '', disguise: 0, gain: '', lost: '', ready: true, rivalReady: true, rivalPoints: 0, lesson } };
  sfx.whisper();
}

/** 練習では、できたことを確かめて次の段階へ */
function followLesson(h: HeistView): void {
  if (h.lesson === null) return;
  const next = advanceLesson(h.side, { heist: h.state, lesson: h.lesson });
  if (next.lesson !== h.lesson) sfx.shield();
  h.state = next.heist;
  h.lesson = next.lesson;
}

const sendHeist = () => {
  if (screen.name !== 'heist' || screen.heist.cpu || !screen.heist.host) return;
  link?.send({ t: 'heist', state: screen.heist.state, guest: screen.heist.side === 'attacker' ? 'defender' : 'attacker', points: profile.trophies });
};

function settleHeist(h: HeistView): void {
  const { winner } = h.state;
  if (!winner || h.gain) return;
  const prize = PRIZES[h.cpu ? 'cpu' : 'online'];
  const before = profile.trophies;
  const won = winner === h.side;
  updateProfile(reward(profile, won ? prize.win : prize.lose, points(won, before, h.rivalPoints)));
  const diff = profile.trophies - before;
  const changed = rankName(before) !== rankName(profile.trophies);
  h.gain = `🪙 +${won ? prize.win : prize.lose} ／ ランクポイント ${diff >= 0 ? '+' : ''}${diff}（${profile.trophies}）${changed ? ` ／ ${rankName(profile.trophies)}に${diff > 0 ? '昇格' : '降格'}` : ''}`;
  if (winner === h.side) sfx.morning();
  else sfx.bsod();
}

/** 人との対戦ではホストが状態を持つ。ゲストは操作を送るだけ */
function move(h: HeistView, m: Move): void {
  if (h.lost) return;
  if (!h.cpu && !h.host) {
    link?.send({ t: 'move', move: m });
    return;
  }
  const result = play(h.state, m);
  h.state = result.state;
  h.error = result.error;
  if (!result.error) sfx.shield();
  else sfx.error();
  followLesson(h);
  sendHeist();
}

function heistTick(h: HeistView): void {
  if (h.state.winner || h.lost || (!h.cpu && !h.host) || !h.ready || !h.rivalReady) return;
  h.state = step(h.state);
  const rival: Side = h.side === 'attacker' ? 'defender' : 'attacker';
  const rank = rankOf(h.rivalPoints);
  if (h.cpu && h.lesson === null && h.state.time % rank.pace[rival] === 0) {
    const m = cpuMove(h.state, rival, rank, Math.random);
    if (m) h.state = play(h.state, m).state;
  }
  followLesson(h);
  settleHeist(h);
  sendHeist();
  render();
}

/** 攻防戦のボタンを、操作に変える */
function heistAct(h: HeistView, name: string, id: string): void {
  if (name === 'h-jump') {
    app.querySelector(`[data-win="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const disguise = h.disguise;
  const moves: Record<string, Move> = {
    'h-phish': { type: 'phish', lure: Number(id), disguise }, 'h-brute': { type: 'brute', disguise },
    'h-scan': { type: 'scan' }, 'h-persist': { type: 'persist' }, 'h-rotate': { type: 'rotate' }, 'h-stop': { type: 'stop' },
    'h-fast': { type: 'steal', id, speed: 'fast' }, 'h-stealth': { type: 'steal', id, speed: 'stealth' },
    'h-trash': { type: 'trash', mail: Number(id) }, 'h-kill': { type: 'kill', pid: Number(id) }, 'h-unrun': { type: 'unrun', name: id },
    'h-block': { type: 'block', ip: id }, 'h-encrypt': { type: 'encrypt', id }, 'h-password': { type: 'password' },
    'h-antivirus': { type: 'antivirus' }, 'h-quarantine': { type: 'quarantine' }, 'h-network': { type: 'network' },
    'h-escalate': { type: 'escalate' }, 'h-account': { type: 'account' }, 'h-wipe': { type: 'wipe' }, 'h-keylog': { type: 'keylog' },
    'h-pack': { type: 'pack', id }, 'h-peek': { type: 'peek', id }, 'h-inspect': { type: 'inspect', target: id },
    'h-deluser': { type: 'deluser', name: id }, 'h-decoy': { type: 'decoy' },
  };
  if (name === 'h-ready') {
    h.ready = true;
    if (!h.cpu && !h.host) link?.send({ t: 'ready', defense: profile.levels, points: profile.trophies });
    else if (!h.cpu && h.side === 'defender') h.state = applyDefense(h.state, profile.levels);
    sendHeist();
  } else if (name === 'disguise') h.disguise = Number(id);
  else if (name === 'h-again') {
    if (h.cpu || h.host) startHeist(h.side === 'attacker' ? 'defender' : 'attacker', h.cpu, h.host);
  } else if (moves[name]) move(h, moves[name]);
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
  const typing = (active instanceof HTMLInputElement && active.type !== 'checkbox') || active instanceof HTMLTextAreaElement
    ? { name: active.name, value: active.value } : null;
  const scrolls = Array.from(app.querySelectorAll<HTMLElement>('[data-scroll]'), (el) => [el.dataset.scroll, el.scrollTop] as const);
  const view = screen.name === 'game' ? screen.view : null;
  const depth = !view ? 0 : modeOf(view.index) === 'hard' ? 3 : view.index < 0 ? 2 : Math.floor(view.index / 2);
  document.body.dataset.depth = String(depth);
  document.body.dataset.screen = screen.name;
  app.innerHTML = screen.name === 'home' ? homeHtml(homeInfo(screen.notice))
    : screen.name === 'base' ? baseHtml(profile)
      : screen.name === 'maker' ? editorHtml(draft, profile, screen.notice)
        : screen.name === 'heist' ? heistHtml(screen.heist)
        : screen.name === 'lobby' ? lobbyHtml(screen.lobby) : pageHtml(screen.view);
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
    track('virus', 'chapter_clear', 'daily');
  } else {
    const mode = modeOf(view.index) as keyof Reached;
    const local = view.index - firstOf(mode);
    const fresh = local === reached[mode] && !read(DONE_KEYS[mode]);
    if (fresh) updateProfile(reward(profile, COINS.chapter));
    reached[mode] = Math.max(reached[mode], Math.min(COUNTS[mode] - 1, local + 1));
    write(SAVE_KEYS[mode], reached[mode]);
    if (local === COUNTS[mode] - 1) write(DONE_KEYS[mode], 1);
    track('virus', 'chapter_clear', `${mode}-${local + 1}`);
  }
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
    view.overlay = 'destroyed';
    countFail(view);
    clearPopups();
    sfx.bsod();
    glitch();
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
  operate(view, name, id);
}

/** 時間や遠隔操作で起きたことを画面に反映する */
function settle(view: View, result: LiveResult): void {
  view.stage = result.stage;
  view.state = result.state;
  if (result.message) view.message = result.message;
  if (result.destroyed) {
    view.overlay = 'destroyed';
    countFail(view);
    clearPopups();
    sfx.bsod();
  } else if (result.message) sfx.whisper();
  glitch();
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
    const readOnly = view.online?.role === 'analyst';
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
  if (event.name === 'popup') return scamPopup();
  settle(view, applyEvent(view.stage, view.state, event));
}

function tick(): void {
  if (document.hidden) return;
  if (screen.name === 'heist') return heistTick(screen.heist);
  if (screen.name !== 'game') return;
  const view = screen.view;
  if (view.overlay || view.online?.error) return;
  view.elapsed++;
  const before = `${view.message}|${view.stage.procs.length}|${view.state.encrypted}`;
  // 協力ではホストだけが時間を進め、起きたことを相手に伝える
  if (!view.online || view.online.host) {
    const next = advance(view.stage, view.state, view.timers, 1);
    view.timers = next.timers;
    next.events.forEach((e) => {
      if (view.online) link?.send({ t: 'live', name: e.name, id: e.id });
      liveEvent(view, e);
    });
  }
  if (view.overlay || before !== `${view.message}|${view.stage.procs.length}|${view.state.encrypted}`) render();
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
  if (message.t === 'start') {
    if (!host && message.kind === 'coop') show(coopView(false, message.seed, message.guestRole));
    return;
  }
  if (message.t === 'heist') {
    if (host) return;
    if (screen.name !== 'heist' || message.state.time < screen.heist.state.time) startHeist(message.guest, false, false);
    if (screen.name !== 'heist') return;
    screen.heist.state = message.state;
    screen.heist.side = message.guest;
    screen.heist.rivalPoints = message.points;
    if (message.state.time > 0) screen.heist.rivalReady = true;
    if (!message.state.winner) screen.heist.gain = '';
    settleHeist(screen.heist);
    return;
  }
  if (message.t === 'ready') {
    if (!host || screen.name !== 'heist') return;
    screen.heist.rivalReady = true;
    screen.heist.rivalPoints = message.points;
    if (screen.heist.side === 'attacker') screen.heist.state = applyDefense(screen.heist.state, asDefense(message.defense));
    sendHeist();
    return;
  }
  if (message.t === 'move') {
    // 相手は、相手の担当の操作しかできない
    if (host && screen.name === 'heist' && sideOf(message.move) !== screen.heist.side) {
      screen.heist.state = play(screen.heist.state, message.move).state;
      sendHeist();
    }
    return;
  }
  if (screen.name !== 'game') return;
  const view = screen.view;
  const online = view.online;
  if (!online) return;
  if (message.t === 'request') {
    // 操作できるのは操作担当だけ
    if (host && online.kind === 'coop' && online.role === 'analyst') request(view, message.name, message.id);
  } else if (message.t === 'apply') {
    if (!host && online.kind === 'coop') operate(view, message.name, message.id);
  } else if (message.t === 'live') {
    if (!host && online.kind === 'coop') liveEvent(view, { name: message.name, id: message.id });
  } else if (message.t === 'mark') toggle(view.marks, message.id);
  else if (message.t === 'chat') {
    online.chat.push({ mine: false, text: message.text.slice(0, CHAT_MAX) });
    sfx.shield();
  }
}

async function openRoom(kind: MatchKind, code: string, host: boolean): Promise<void> {
  leave();
  const mine = session;
  const lobby: Lobby = { kind, step: host ? 'waiting' : 'joining', code, error: '', points: profile.trophies };
  screen = { name: 'lobby', lobby };
  render();
  const fail = (text: string) => {
    if (mine !== session) return;
    if (screen.name === 'game' && screen.view.online) screen.view.online.error = text;
    else if (screen.name === 'heist') screen.heist.lost = text;
    else screen = { name: 'lobby', lobby: { ...lobby, step: 'choose', error: text } };
    render();
  };
  try {
    const opened = await connect(code, host, {
      onOpen: () => {
        if (mine !== session) return;
        if (host) {
          if (kind === 'versus') startHeist('defender', false, true);
          else startMatch(kind, 'analyst');
        }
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
    case 'daily': leave(); track('virus', 'start', 'daily'); show(dailyView()); return true;
    case 'practice': leave(); show(dailyView(randomSeed())); return true;
    case 'story': {
      const mode = id as keyof Reached;
      track('virus', 'start', `${mode}-${reached[mode] + 1}`);
      show(chapterView(firstOf(mode) + reached[mode]));
      return true;
    }
    case 'jump': {
      const idx = Number(id);
      const mode = modeOf(idx);
      if (mode === 'easy' || mode === 'hard') {
        track('virus', 'start', `${mode}-${idx - firstOf(mode) + 1}`);
      }
      show(chapterView(idx));
      return true;
    }
    case 'lobby': screen = { name: 'lobby', lobby: { kind: id as MatchKind, step: 'choose', code: '', error: '', points: profile.trophies } }; return true;
    case 'base': leave(); screen = { name: 'base' }; return true;
    case 'maker': leave(); screen = { name: 'maker', notice: '' }; return true;
    case 'cpu': leave(); track('virus', 'start', 'heist'); startHeist(id as Side, true, true); return true;
    case 'ed-add': {
      if (id === 'items') draft.items.push(newItem(draft.items.length + 1));
      else if (id === 'apps') draft.apps.push(newApp(draft.apps.length + 1));
      else draft.notes.push({ name: `メモ${draft.notes.length + 1}.txt`, text: '' });
      saveDraft();
      return true;
    }
    case 'ed-remove': removeFromDraft(id); return true;
    case 'ed-reset':
      if (window.confirm('下書きを消して、最初から作りますか？')) {
        draft = newCustom(randomSeed());
        saveDraft();
      }
      return true;
    case 'ed-test': {
      const error = customError(draft);
      if (error) screen = { name: 'maker', notice: error };
      else show(customView(structuredClone(draft), true));
      return true;
    }
    case 'buy': updateProfile(buy(profile, id as DefenseId)); return true;
    case 'tutorial': startLesson(id as Side); return true;
    case 'play-work': {
      const shared = sharedView(id);
      if (shared) show(shared);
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
  if (navigate(name, id)) return;
  if (screen.name === 'heist') return heistAct(screen.heist, name, id);
  if (screen.name !== 'game') return;
  const view = screen.view;
  if (isDeviceAction(name)) return request(view, name, id);
  switch (name) {
    case 'tab':
      view.tab = id as Tab;
      view.windows = [...view.windows.filter((w) => w !== id), id];
      return;
    case 'open':
      view.selected = id;
      view.windows = [...view.windows.filter((w) => w !== 'props'), 'props'];
      return;
    case 'close-win': view.windows = view.windows.filter((w) => w !== id); return;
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
  if (['home', 'jump', 'daily', 'practice', 'story', 'lobby', 'again', 'base', 'maker', 'cpu', 'h-again', 'tutorial', 'ed-test', 'play-work'].includes(name)) window.scrollTo(0, 0);
});

document.body.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-scam]');
  if (!el) return;
  el.closest('.scam')?.remove();
  if (el.dataset.scam !== 'trap' || screen.name !== 'game') return;
  const view = screen.view;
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

app.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (screen.name !== 'maker' || !el.dataset.edit) return;
  editDraft(el.dataset.edit, el.type === 'checkbox' ? el.checked : el.value);
});

enableDrag(app, (key, point) => {
  if (screen.name === 'game') screen.view.positions[key] = point;
});
window.matchMedia('(min-width: 900px)').addEventListener('change', () => render());

app.addEventListener('change', (ev) => {
  const select = ev.target as HTMLElement;
  if (screen.name === 'maker' && select.dataset.edit) {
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
track('virus', 'visit');
