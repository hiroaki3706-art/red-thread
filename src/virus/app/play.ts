// 謎解きの操作、クリア判定、時間の進行。
import { sfx } from '../../audio';
import { addWork, reward } from '../base/profile';
import { runCommand } from '../console/run';
import { loadDaily, markCleared, saveDaily, today } from '../daily/record';
import { advance, applyEvent, type LiveEvent, type LiveResult } from '../live/behaviors';
import { type DeviceAction } from '../online/match';
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup } from '../rules';
import { type Result, type Stage } from '../types';
import { firstOf, modeOf, type Reached, type View } from '../views';
import { SAVE_KEYS, DONE_KEYS, COUNTS, read, write, reached } from './progress';
import { ctx, updateProfile } from './state';
import { blankView } from './factory';
import { render } from './render';
import { glitch, bootScreen, clearPopups, scamPopup } from './effects';
import { heistTick } from './heist';

const COINS = { daily: 100, practice: 20, chapter: 30, work: 30, coop: 50 };

const CONSOLE_LINES = 200;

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
    updateProfile(reward(ctx.profile, COINS.coop));
  } else if (view.maker) {
    const { code, testing } = view.maker;
    if (testing) updateProfile(addWork(ctx.profile, { code, title: view.stage.title }));
    else if (!ctx.profile.solved.includes(code)) updateProfile({ ...reward(ctx.profile, COINS.work), solved: [...ctx.profile.solved, code] });
  } else if (view.daily) {
    if (view.daily.practice) return updateProfile(reward(ctx.profile, COINS.practice));
    const before = loadDaily(today().key);
    const record = markCleared(before);
    saveDaily(record);
    if (!before.cleared) updateProfile(reward(ctx.profile, COINS.daily));
    view.daily.streak = record.streak;
    view.daily.cleared = true;
  } else {
    const mode = modeOf(view.index) as keyof Reached;
    const local = view.index - firstOf(mode);
    const fresh = local === reached[mode] && !read(DONE_KEYS[mode]);
    if (fresh) updateProfile(reward(ctx.profile, COINS.chapter));
    reached[mode] = Math.max(reached[mode], Math.min(COUNTS[mode] - 1, local + 1));
    write(SAVE_KEYS[mode], reached[mode]);
    if (local === COUNTS[mode] - 1) write(DONE_KEYS[mode], 1);
  }
}

// ---- 端末の操作 ----

export function apply(view: View, result: Result, sound: () => void = () => {}): void {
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
export function operate(view: View, name: DeviceAction, id: string): void {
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
export function request(view: View, name: DeviceAction, id: string): void {
  if (view.online?.kind === 'coop') {
    if (view.online.role !== 'operator' && !view.online.host) return;
    if (view.online.error) return;
    if (!view.online.host) return ctx.link?.send({ t: 'request', name, id });
    ctx.link?.send({ t: 'apply', name, id });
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

export function typeCommand(view: View, line: string): void {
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

export function liveEvent(view: View, event: LiveEvent): void {
  if (event.name === 'popup') return scamPopup();
  settle(view, applyEvent(view.stage, view.state, event));
}

export function tick(): void {
  if (document.hidden) return;
  if (ctx.screen.name === 'heist') return heistTick(ctx.screen.heist);
  if (ctx.screen.name !== 'game') return;
  const view = ctx.screen.view;
  if (view.overlay || view.online?.error) return;
  view.elapsed++;
  const before = `${view.message}|${view.stage.procs.length}|${view.state.encrypted}`;
  // 協力ではホストだけが時間を進め、起きたことを相手に伝える
  if (!view.online || view.online.host) {
    const next = advance(view.stage, view.state, view.timers, 1);
    view.timers = next.timers;
    next.events.forEach((e) => {
      if (view.online) ctx.link?.send({ t: 'live', name: e.name, id: e.id });
      liveEvent(view, e);
    });
  }
  if (view.overlay || before !== `${view.message}|${view.stage.procs.length}|${view.state.encrypted}`) render();
}

// ---- 移動と通信 ----

export function toggle(set: Set<string>, id: string): void {
  if (!set.delete(id)) set.add(id);
}
