// 画面の切り替え、操作の受け付け、時間の進行。
import './style.css';
import { sfx, toggleMute } from '../audio';
import { addWork, buy, loadProfile, reward, saveProfile, type Profile, type UpgradeId } from './base/profile';
import { ATTACKS, CARDS, isAttack, type AttackId, type CardId } from './battle/cards';
import { BLUNDER_DAMAGE, CLEAN_BONUS, MATCH_SECONDS, TRAP_DAMAGE, charge, cpuLevel, cpuReceive, createCpu, createFighter, damage, judge, playCard, tickCpu, tickFighter, type Outcome } from './battle/engine';
import { inject, isCleaned } from './battle/inject';
import { generate } from './daily/generate';
import { loadDaily, markCleared, saveDaily, today } from './daily/record';
import { advance, applyEvent, type LiveEvent } from './live/behaviors';
import { decodeDesign, encodeDesign, isDesign, type Design } from './maker/code';
import { CHAT_MAX, CODE_LENGTH, formatTime, isDeviceAction, makeCode, normalizeCode, otherRole, type DeviceAction, type MatchKind, type Message, type Role } from './online/match';
import { connect, type Link } from './online/peer';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from './rules';
import { dailyText, share } from './share';
import { ALL_STAGES, HARD_STAGES, STAGES } from './stages';
import type { Result, Stage } from './types';
import { createRng } from '../logic/rules';
import { homeHtml, lobbyHtml, type Lobby } from './ui/home';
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
/** 対戦の報酬 [コイン, トロフィー] */
const PRIZES: Record<'cpu' | 'online', Record<Outcome, [number, number]>> = {
  cpu: { win: [60, 30], draw: [20, 0], lose: [10, -15] },
  online: { win: [80, 30], draw: [30, 0], lose: [20, -15] },
};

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
  | { name: 'lobby'; lobby: Lobby }
  | { name: 'game'; view: View };

let screen: Screen = { name: 'home', notice: '' };
let link: Link | null = null;
/** 接続をやり直した後に、古い接続の通知を無視する */
let session = 0;

// ---- 画面の中身を作る ----

const blankView = () => ({
  tab: 'procs' as Tab, selected: null, showHidden: false, hintsShown: 0, marks: new Set<string>(), checked: new Set<string>(),
  message: '', voice: '', overlay: 'greeting' as View['overlay'], timers: {}, elapsed: 0,
});

const viewOf = (stage: Stage, extra: Partial<View> = {}): View => ({
  ...blankView(), stage, daily: null, online: null, maker: null, battle: null, index: -1, reached, state: initialState(stage), ...extra,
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

/** online を省くと CPU 戦 */
function battleView(seed: number, online: OnlineInfo | null): View {
  const base = generate(seed, '対戦', { parts: [], decoys: 3 }).stage;
  const stage: Stage = { ...base, brief: '送られてくるウイルスを駆除しながら、カードで相手を攻めてください。' };
  const start = inject(stage, initialState(stage), 'lone', 0, createRng(seed));
  const me = createFighter(profile.levels, Math.random);
  const level = cpuLevel(profile.trophies);
  return viewOf(start.stage, {
    state: start.state, online, overlay: null,
    message: '試合開始！まず、届いている1匹を駆除してください。',
    battle: {
      me, them: { hp: 100, maxHp: 100, threats: 1 }, cpu: online ? null : createCpu(), cpuLevel: level,
      threats: [{ seq: 0, card: 'lone' }], nextSeq: 1, elapsed: 0, result: null, gain: '',
    },
  });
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
    : screen.name === 'base' ? baseHtml(profile, cpuLevel(profile.trophies))
      : screen.name === 'maker' ? makerHtml(profile, screen.notice)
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
  const b = view.battle;
  if (!b) return;
  const text = (key: string, value: string) => {
    const el = app.querySelector(`[data-live="${key}"]`);
    if (el) el.textContent = value;
  };
  const bar = (key: string, value: number) => {
    const el = app.querySelector<HTMLProgressElement>(`progress[data-live="${key}"]`);
    if (el) el.value = value;
  };
  text('time', formatTime((MATCH_SECONDS - b.elapsed) * 1000));
  text('me-text', String(Math.ceil(b.me.hp)));
  text('them-text', String(Math.ceil(b.them.hp)));
  text('energy', String(Math.floor(b.me.energy)));
  bar('me', b.me.hp);
  bar('them', b.them.hp);
  bar('energybar', b.me.energy);
  app.querySelectorAll<HTMLButtonElement>('.battle-card').forEach((el) => {
    el.disabled = b.me.energy < Number(el.dataset.cost) || b.result !== null;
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

function finishBattle(view: View, outcome: Outcome): void {
  const b = view.battle;
  if (!b || b.result) return;
  const [coins, trophies] = PRIZES[view.online ? 'online' : 'cpu'][outcome];
  const before = profile.trophies;
  updateProfile(reward(profile, coins, trophies));
  b.result = outcome;
  b.gain = `🪙 +${coins} 🏆 ${profile.trophies - before >= 0 ? '+' : ''}${profile.trophies - before}`;
  view.overlay = 'cleared';
  clearPopups();
  if (outcome === 'win') sfx.morning();
  else sfx.bsod();
  render();
}

/** 勝敗を決めるのは、CPU戦では自分、人との対戦ではホスト */
function checkBattle(view: View): void {
  const b = view.battle;
  if (!b || b.result || (view.online && !view.online.host)) return;
  const outcome = judge(b.me, b.them, b.elapsed);
  if (!outcome) return;
  link?.send({ t: 'result', host: outcome });
  finishBattle(view, outcome);
}

const sendHp = (view: View) => {
  if (view.battle && view.online) link?.send({ t: 'hp', hp: view.battle.me.hp, maxHp: view.battle.me.maxHp, threats: view.battle.threats.length });
};

/** 駆除できた脅威を外して、電力を返す */
function settleThreats(view: View): boolean {
  const b = view.battle;
  if (!b) return false;
  const left = b.threats.filter((t) => !isCleaned(view.stage, view.state, t.seq));
  const cleaned = b.threats.length - left.length;
  if (!cleaned) return false;
  b.threats = left;
  b.me = charge(b.me, cleaned * CLEAN_BONUS);
  view.message = `✅ 脅威を駆除しました。⚡+${cleaned * CLEAN_BONUS}`;
  sfx.shield();
  return true;
}

/** 相手のカードが届いた */
function incoming(view: View, card: AttackId): void {
  const b = view.battle;
  if (!b || b.result) return;
  if (b.me.shield) {
    b.me = { ...b.me, shield: false };
    view.message = `🛡 防壁が「${CARDS[card].name}」を防ぎました。`;
    sfx.shield();
    return;
  }
  const seq = b.nextSeq++;
  const next = inject(view.stage, view.state, card, seq, Math.random);
  view.stage = next.stage;
  view.state = next.state;
  b.threats.push({ seq, card });
  view.message = `⚠️ 相手から「${CARDS[card].name}」が届きました！`;
  if (ATTACKS[card].behavior === 'popup') scamPopup();
  sfx.whisper();
  glitch();
}

function useCard(view: View, index: number): void {
  const b = view.battle;
  if (!b || b.result || view.online?.error) return;
  const played = playCard(b.me, index);
  if (!played) return;
  b.me = played.fighter;
  const card: CardId = played.card;
  if (isAttack(card)) {
    if (b.cpu) b.cpu = cpuReceive(b.cpu, card, b.cpuLevel);
    else link?.send({ t: 'card', card });
    view.message = `${CARDS[card].icon}「${CARDS[card].name}」を送り込みました。`;
    sfx.shred();
  } else if (card === 'scan') {
    view.stage.files.filter((f) => f.kind === 'malware' && !view.state.deleted.includes(f.id)).forEach((f) => view.marks.add(f.id));
    view.message = '🔍 偽物のファイルに⚑印を付けました。';
    sfx.shield();
  } else {
    view.message = '🛡 防壁を張りました。次の攻撃を1回防ぎます。';
    sfx.shield();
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
    if (view.battle) {
      // 対戦では壊れきらず、耐久力が減る
      view.battle.me = damage(view.battle.me, BLUNDER_DAMAGE);
      view.message = `💥 誤操作！耐久力 -${BLUNDER_DAMAGE}（${result.message}）`;
    } else {
      view.overlay = 'destroyed';
      countFail(view);
      clearPopups();
    }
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
  if (view.battle && (name === 'reboot' || name === 'restart')) return;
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
  settleThreats(view);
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
  checkBattle(view);
  sendHp(view);
}

// ---- 時間の進行 ----

function liveEvent(view: View, event: LiveEvent): void {
  if (event.name === 'popup') return scamPopup();
  const result = applyEvent(view.stage, view.state, event);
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

function tick(): void {
  if (screen.name !== 'game' || document.hidden) return;
  const view = screen.view;
  if (view.overlay || view.online?.error) return;
  view.elapsed++;
  const before = `${view.message}|${view.stage.procs.length}|${view.battle?.threats.length}`;
  const b = view.battle;
  // 協力ではホストだけが時間を進め、起きたことを相手に伝える
  if (!view.online || view.online.host || b) {
    const step = advance(view.stage, view.state, view.timers, 1);
    view.timers = step.timers;
    // 対戦の身代金は書類ではなく耐久力を削る
    step.events.filter((e) => !(b && e.name === 'encrypt')).forEach((e) => {
      if (view.online?.kind === 'coop') link?.send({ t: 'live', name: e.name, id: e.id });
      liveEvent(view, e);
    });
  }
  if (b) {
    b.elapsed++;
    b.me = tickFighter(b.me, b.threats.map((t) => t.card), 1);
    if (b.cpu) {
      const next = tickCpu(b.cpu, b.cpuLevel, 1, Math.random);
      b.cpu = next.cpu;
      b.them = { hp: next.cpu.hp, maxHp: next.cpu.maxHp, threats: next.cpu.threats.length };
      if (next.attack) incoming(view, next.attack);
    }
    sendHp(view);
    checkBattle(view);
    updateHud(view);
  }
  if (view.overlay || before !== `${view.message}|${view.stage.procs.length}|${view.battle?.threats.length}`) render();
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
  show(kind === 'coop' ? coopView(true, seed, guestRole ? otherRole(guestRole) : null) : battleView(seed, onlineInfo(kind, true, null)));
}

function receive(message: Message, host: boolean): void {
  if (message.t === 'start') {
    if (!host) show(message.kind === 'coop' ? coopView(false, message.seed, message.guestRole) : battleView(message.seed, onlineInfo('versus', false, null)));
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
  } else if (message.t === 'live') {
    if (!host && online.kind === 'coop') liveEvent(view, { name: message.name, id: message.id });
  } else if (message.t === 'mark') toggle(view.marks, message.id);
  else if (message.t === 'chat') {
    online.chat.push({ mine: false, text: message.text.slice(0, CHAT_MAX) });
    sfx.shield();
  } else if (message.t === 'card') {
    if (isAttack(message.card)) incoming(view, message.card);
  } else if (message.t === 'hp') {
    if (!view.battle) return;
    view.battle.them = { hp: Math.min(message.hp, message.maxHp), maxHp: message.maxHp, threats: message.threats };
    checkBattle(view);
    updateHud(view);
  } else if (message.t === 'result' && !host) {
    finishBattle(view, message.host === 'win' ? 'lose' : message.host === 'lose' ? 'win' : 'draw');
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
        // 耐久力の知らせは毎秒届くので、数字の書き換えだけで済ませる
        if (message.t !== 'hp') render();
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
    case 'cpu': leave(); show(battleView(randomSeed(), null)); return true;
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
    case 'card': useCard(view, Number(id)); return;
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
      if (!online) return show(battleView(randomSeed(), null));
      if (!online.host || online.error) return;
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
  if (['home', 'jump', 'daily', 'practice', 'story', 'lobby', 'again', 'base', 'maker', 'cpu', 'play-work'].includes(name)) window.scrollTo(0, 0);
});

document.body.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-scam]');
  if (!el) return;
  el.closest('.scam')?.remove();
  if (el.dataset.scam !== 'trap' || screen.name !== 'game') return;
  const view = screen.view;
  if (view.battle) {
    view.battle.me = damage(view.battle.me, TRAP_DAMAGE);
    view.message = `それは偽の警告でした。耐久力 -${TRAP_DAMAGE}`;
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
