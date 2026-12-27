import { sfx } from '../audio';
import { LEECH_LINES, MIMIC_TEXTS, POPUP_TEXTS, TOOLS, TOOL_IDS } from '../data';
import { t, tr } from '../i18n';
import {
  COMBO_WINDOW_SEC, comboScore, crossedOverdrive, ENDLESS_EVENT_SEC, endlessEvent, hazardAt, overlaps, stepFlight, withinBlast,
} from '../logic/rules';
import { markHintSeen, saveMeta } from '../storage';
import type { AnomalyKind, AnomalyWin, NightEvent, Text, ToolId } from '../types';
import * as desk from '../ui/desktop';
import * as fx from '../ui/fx';
import { currentNight, emptyCooldowns, game, has, meta } from './state';

export type Cause = 'close' | 'trash' | 'dunk' | 'bowling' | 'tool';
export type Outcome = 'survived' | 'crashed';

const HARD_WINDOW_CAP = 16;
const LONG_COMBO_SEC = 5;
const WATCHER_LEAVES_AFTER_SEC = 7;
const BOSS_HP = 8;
const BOMB_FUSE_SEC = 8;
const BOMB_DAMAGE = 18;
const UPDATE_FUSE_SEC = 8;
const UPDATE_HP = 6;
const BLACKOUT_SEC = 8;
const STORM_SIZE = 6;
const EVENT_LULL_SEC = 5;
/** 事件がある分、全体の減りは抑える */
const DRAIN_SCALE = 0.72;
const CAUSE_SCORE: Record<Cause, number> = { close: 60, tool: 80, trash: 120, bowling: 150, dunk: 250 };
/** 手で掴んで倒すほどコンボが伸びる。×ボタンでは伸びない */
const CAUSE_COMBO: Record<Cause, number> = { close: 0, tool: 1, trash: 1, bowling: 1, dunk: 2 };

let winSeq = 1;
let topZ = 10;
let onEnd: (outcome: Outcome) => void = () => {};
export let crashedBy = '';
export let draggingId: string | null = null;

export const setDragging = (id: string | null): void => {
  draggingId = id;
};
export const setEndHandler = (handler: (outcome: Outcome) => void): void => {
  onEnd = handler;
};
export const bringToFront = (win: AnomalyWin): void => {
  win.zIndex = ++topZ;
};
const find = (id: string): AnomalyWin | undefined => game.windows.find((w) => w.id === id);
const pick = <T>(arr: readonly T[], random: () => number): T => arr[Math.floor(random() * arr.length)];

export function resetNight(): void {
  game.maxRam = has('backup_ram') ? 120 : 100;
  Object.assign(game, {
    ram: game.maxRam, cpu: 70, elapsed: 0, spawnTimer: 1, bossTimer: 0, heartTimer: 0, firewallTimer: 0,
    safeModeUsed: false, bossSpawned: false, messagesShown: 0, eventsFired: 0, blackout: 0, combo: 0, comboTimer: 0, maxCombo: 0,
    mistakes: 0, shredded: 0, targeting: null, hazard: null, warned: null, cooldowns: emptyCooldowns(), windows: [],
  });
  draggingId = null;
}

interface Template {
  w: number;
  h: number;
  hp: number;
  drain: number;
  title: Text;
  body: Text;
}

function template(kind: AnomalyKind): Template {
  const adFactor = has('adblocker') ? 0.5 : 1;
  switch (kind) {
    case 'popup':
      return { ...pick(POPUP_TEXTS, game.random), w: 240, h: 135, hp: 1, drain: 1.8 * adFactor };
    case 'runaway':
      return {
        w: 225, h: 128, hp: 1, drain: 2.3 * adFactor,
        title: ['逃げ惑うエラー.exe', 'runaway_error.exe'],
        body: ['「捕まえてみなよ！」', '"Catch me if you can!"'],
      };
    case 'mimic':
      return { ...pick(MIMIC_TEXTS, game.random), w: 250, h: 142, hp: 1, drain: 2.2 };
    case 'leech':
      return {
        w: 220, h: 130, hp: 2, drain: 4.2,
        title: ['MEMORY_LEECH.dll', 'MEMORY_LEECH.dll'], body: pick(LEECH_LINES, game.random),
      };
    case 'watcher':
      return {
        w: 210, h: 145, hp: 1, drain: 1,
        title: ['CAM_04_WATCHER', 'CAM_04_WATCHER'],
        body: ['こちらを見ている…', 'It is looking at you...'],
      };
    case 'bomb':
      return {
        w: 200, h: 122, hp: 1, drain: 0,
        title: ['💣 LOGIC_BOMB.exe', '💣 LOGIC_BOMB.exe'],
        body: ['群れに投げ込め！放置すると爆発', 'Fling it into a crowd!'],
      };
    case 'update':
      return {
        w: 260, h: 132, hp: UPDATE_HP, drain: 1,
        title: ['⚠ 強制アップデート', '⚠ Forced update'],
        body: ['×を連打して中断しろ！掴めない', 'Mash the X to cancel! It cannot be grabbed'],
      };
    case 'boss':
      return {
        w: 300, h: 175, hp: BOSS_HP, drain: 3.6,
        title: ['☠️ KERNEL_PANIC.SYS', '☠️ KERNEL_PANIC.SYS'],
        body: ['他の窓をぶつけるか、ゴミ箱に捨てて削れ！', 'Throw windows at it, or shred them to hurt it!'],
      };
  }
}

export function spawn(forced?: AnomalyKind, at?: { x: number; y: number }): AnomalyWin | undefined {
  const night = currentNight();
  // 狭い画面は指で塞がるぶん1体減らす。本日のシフトは全員同じ条件にする
  const narrow = desk.bounds().w < 600 && game.mode !== 'daily';
  const limit = forced ? HARD_WINDOW_CAP : night.maxConcurrent - (narrow ? 1 : 0);
  if (game.windows.length >= limit) return undefined;

  let kind = forced ?? pick(night.pool, game.random);
  // 視線は同時に1体まで。放置して帰るのを待っても勝てるようにする
  if (kind === 'watcher' && game.windows.some((w) => w.kind === 'watcher')) kind = 'popup';
  const tpl = template(kind);
  const { w: deskW, h: deskH } = desk.bounds();
  const scale = deskW < 600 ? 0.78 : 1;
  const w = Math.round(tpl.w * scale);
  const h = Math.round(tpl.h * (scale < 1 ? 0.9 : 1));
  const safeLeft = Math.min(120, deskW * 0.22);

  const win: AnomalyWin = {
    id: `w${winSeq++}`,
    kind,
    title: tpl.title,
    body: tpl.body,
    x: Math.round(safeLeft + game.random() * Math.max(0, deskW - safeLeft - w - 8)),
    y: Math.round(16 + game.random() * Math.max(0, deskH - h - 24)),
    w,
    h,
    hp: tpl.hp,
    maxHp: tpl.hp,
    drainRate: tpl.drain,
    vx: (game.random() - 0.5) * 80,
    vy: (game.random() - 0.5) * 80,
    frozenTimer: 0,
    revealed: false,
    zIndex: ++topZ,
    age: 0,
    fuse: kind === 'bomb' ? BOMB_FUSE_SEC : kind === 'update' ? UPDATE_FUSE_SEC : 0,
    flying: false,
    hitIds: [],
  };

  if (at) {
    win.x = Math.max(0, Math.min(deskW - w, at.x));
    win.y = Math.max(0, Math.min(deskH - h, at.y));
  }
  if (kind === 'watcher') game.watcherSeen++;
  game.windows.push(win);
  desk.addWindow(win);
  sfx.spawn();
  return win;
}

/** 爆風で周りを巻き込む。放置して爆発させた場合は自分が痛い */
function explode(win: AnomalyWin, weaponized: boolean): void {
  removeWindow(win);
  fx.burst(win.x + win.w / 2, win.y + win.h / 2, 'pop');
  fx.blast(win.x + win.w / 2, win.y + win.h / 2);
  fx.shake();
  sfx.explode();
  if (!weaponized) mistake(win, BOMB_DAMAGE, t(`-${BOMB_DAMAGE}% 爆発した！`, `-${BOMB_DAMAGE}% BOOM!`));
  for (const other of [...game.windows]) {
    if (other.kind !== 'watcher' && find(other.id) && withinBlast(win, other)) damage(other.id, 1, 'bowling');
  }
}

/** 事件：まとめて押し寄せる、爆弾、停電、アップデート */
export function trigger(kind: NightEvent): void {
  const { w, h } = desk.bounds();
  if (kind === 'storm') {
    // 固まって出るので、1枚投げ込めば連鎖する
    const cx = w * (0.35 + game.random() * 0.3);
    const cy = h * (0.2 + game.random() * 0.3);
    for (let i = 0; i < STORM_SIZE; i++) {
      const win = spawn('popup', { x: cx + (i % 3) * 70 - 130, y: cy + Math.floor(i / 3) * 90 + i * 8 });
      if (win) win.drainRate *= 0.2;
    }
    fx.banner(t('ポップアップの嵐！投げ込め', 'POPUP STORM! Throw into it'));
  } else if (kind === 'bombs') {
    spawn('bomb');
    spawn('bomb');
    for (let i = 0; i < 3; i++) spawn('popup');
    fx.banner(t('💣 爆弾が届いた', '💣 BOMB DELIVERY'));
  } else if (kind === 'update') {
    spawn('update');
    fx.banner(t('⚠ 勝手に更新が始まった', '⚠ UPDATE STARTED'));
  } else {
    game.blackout = BLACKOUT_SEC;
    desk.setBlackout(true);
    for (let i = 0; i < 2; i++) spawn('popup');
    fx.banner(t('停電……明かりは手元だけ', 'BLACKOUT'));
  }
  sfx.error();
}

/** 時限式の怪異を進める。消えたら true */
function tickFuse(win: AnomalyWin, dt: number): boolean {
  win.fuse -= dt;
  desk.showFuse(win, win.kind === 'bomb' ? BOMB_FUSE_SEC : UPDATE_FUSE_SEC);
  if (win.fuse > 0) return false;
  if (win.kind === 'bomb') {
    explode(win, false);
  } else {
    removeWindow(win);
    mistake(win, 8, t('更新が完了した！増えた', 'Update installed! They multiplied'));
    for (let i = 0; i < 3; i++) spawn('popup', { x: win.x + i * 60, y: win.y + i * 40 });
  }
  return true;
}

function removeWindow(win: AnomalyWin): void {
  game.windows = game.windows.filter((w) => w !== win);
  desk.removeWindow(win.id);
}

export function destroy(id: string, cause: Cause): void {
  const win = find(id);
  if (!win) return;
  const cx = win.x + win.w / 2;
  const cy = win.y + win.h / 2;
  removeWindow(win);

  const shredded = cause === 'trash' || cause === 'dunk';
  const before = game.combo;
  game.combo += CAUSE_COMBO[cause];
  if (CAUSE_COMBO[cause] > 0) {
    game.comboTimer = has('long_combo') ? LONG_COMBO_SEC : COMBO_WINDOW_SEC;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    meta.bestCombo = Math.max(meta.bestCombo, game.combo);
  }
  const points = comboScore(win.kind === 'boss' ? 1500 : CAUSE_SCORE[cause], game.combo);
  game.score += points;
  game.shredded++;
  meta.totalShredded++;

  fx.burst(cx, cy, shredded ? 'shred' : 'pop');
  const label = cause === 'dunk' ? 'SLAM DUNK! ' : cause === 'bowling' ? 'STRIKE! ' : '';
  fx.floatText(cx - 30, cy - 10, `${label}+${points}`, 'good');
  if (shredded) sfx.shred();
  else sfx.kill();
  if (game.combo > 1 && game.combo !== before) sfx.combo(game.combo);

  if (crossedOverdrive(before, game.combo)) {
    game.ram = Math.min(game.maxRam, game.ram + 8);
    game.cpu = 100;
    fx.banner('OVERDRIVE!  RAM +8%  CPU MAX');
    sfx.shield();
  }
  if (shredded && has('magnet_trash')) game.ram = Math.min(game.maxRam, game.ram + 4);
  if (cause === 'tool' && has('chain_kill')) game.cpu = Math.min(100, game.cpu + 12);
  if (cause !== 'close') markHintSeen();

  if (win.kind === 'watcher') {
    game.watcherKills++;
    desk.whisper(t('……また遠くなった', '...farther away again.'));
  }
  // 取り巻きをシュレッダーにかけるとボスも削れる
  if (shredded && win.kind !== 'boss') {
    const boss = game.windows.find((w) => w.kind === 'boss');
    if (boss) damage(boss.id, 1, 'trash');
  }
  saveMeta(meta);
}

export function damage(id: string, amount: number, cause: Cause): void {
  const win = find(id);
  if (!win) return;
  win.hp -= amount;
  if (win.hp <= 0) {
    destroy(id, cause);
    return;
  }
  sfx.kill();
  desk.flashHit(win);
}

export function mistake(win: AnomalyWin, cost: number, message: string): void {
  game.ram = Math.max(0, game.ram - cost);
  game.combo = 0;
  game.mistakes++;
  sfx.error();
  fx.shake();
  fx.floatText(win.x + 10, win.y, message, 'bad');
}

export function closeButton(win: AnomalyWin): void {
  if (win.kind === 'runaway' && win.frozenTimer <= 0) {
    const { w, h } = desk.bounds();
    win.x = Math.random() * Math.max(0, w - win.w);
    win.y = Math.random() * Math.max(0, h - win.h);
    desk.place(win);
    fx.floatText(win.x, win.y, t('避けられた！何かぶつけろ', 'Dodged! Throw something at it'), 'info');
    sfx.whoosh();
  } else if (win.kind === 'update') damage(win.id, 1, win.hp <= 1 ? 'bowling' : 'close');
  else if (win.kind === 'bomb') {
    fx.floatText(win.x, win.y, t('×は効かない！投げろ', 'The X does nothing! Fling it'), 'info');
  } else if (win.kind === 'mimic' && !win.revealed) mistake(win, 12, t('-12% 罠だ！掴んで捨てろ', '-12% A trap! Grab it instead'));
  else damage(win.id, 1, 'close');
}

export function trapButton(win: AnomalyWin): void {
  mistake(win, 5, t('偽ボタン！増殖した！', 'Fake button! It multiplied!'));
  spawn('popup');
}

export function launch(win: AnomalyWin, vx: number, vy: number): void {
  if (win.kind === 'boss') return;
  Object.assign(win, { flying: true, vx, vy, hitIds: [] });
  desk.setFlying(win, true);
  sfx.whoosh();
  markHintSeen();
}

export function dropInTrash(win: AnomalyWin): void {
  if (win.kind === 'boss') {
    fx.floatText(win.x, win.y, t('重すぎて捨てられない！', 'Too heavy to trash!'), 'info');
    return;
  }
  if (game.hazard === 'jam') {
    fx.floatText(win.x, win.y, t('ゴミ箱が応答しません！', 'Trash is not responding!'), 'bad');
    sfx.error();
    return;
  }
  destroy(win.id, 'trash');
}

/** 掴めない怪異。掴もうとした理由を返す */
export function grabRefusal(win: AnomalyWin): string | null {
  if (win.kind === 'runaway' && win.frozenTimer <= 0) return t('すばしこくて掴めない！何かぶつけろ', 'Too slippery! Throw something at it');
  if (win.kind === 'update') return t('掴めない！×を連打', 'Cannot grab it! Mash the X');
  return null;
}

function fly(win: AnomalyWin, dt: number): void {
  const { w, h } = desk.bounds();
  const still = stepFlight(win, dt, w, h);
  const trash = desk.trashRect();
  if (game.hazard !== 'jam' && overlaps(win, trash)) {
    destroy(win.id, 'dunk');
    return;
  }
  for (const other of [...game.windows]) {
    // 視線は巻き込まない（うっかり消して結末が変わらないように）
    if (other === win || other.kind === 'watcher' || win.hitIds.includes(other.id) || !overlaps(win, other)) continue;
    win.hitIds.push(other.id);
    fx.shake();
    if (win.kind === 'bomb') return explode(win, true);
    damage(other.id, 1, 'bowling');
  }
  if (!still) {
    if (win.kind === 'bomb') return explode(win, true);
    // 何かを巻き込んで止まった窓は、衝撃で自分も壊れる
    if (win.hitIds.length > 0) {
      damage(win.id, 1, 'bowling');
      if (!find(win.id)) return;
    }
    win.flying = false;
    win.vx = (game.random() - 0.5) * 80;
    win.vy = (game.random() - 0.5) * 80;
    desk.setFlying(win, false);
  }
  desk.place(win);
}

function flee(win: AnomalyWin, dt: number, pointer: { x: number; y: number }): void {
  const { w: deskW, h: deskH } = desk.bounds();
  const dx = win.x + win.w / 2 - pointer.x;
  const dy = win.y + win.h / 2 - pointer.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 165 && dist > 1) {
    const speed = has('cursor_lock') ? 90 : 200;
    win.x += (dx / dist) * speed * dt;
    win.y += (dy / dist) * speed * dt;
  } else {
    win.x += win.vx * dt;
    win.y += win.vy * dt;
  }
  const maxX = Math.max(0, deskW - win.w - 8);
  const maxY = Math.max(0, deskH - win.h - 8);
  if (win.x < 0 || win.x > maxX) win.vx *= -1;
  if (win.y < 8 || win.y > maxY) win.vy *= -1;
  win.x = Math.min(maxX, Math.max(0, win.x));
  win.y = Math.min(maxY, Math.max(8, win.y));
  desk.place(win);
}

function updateHazard(): void {
  const { active, next } = hazardAt(game.elapsed);
  if (next && next !== game.warned) {
    fx.banner(next === 'jam' ? t('⚠ ゴミ箱が壊れる', '⚠ TRASH FAILING') : t('⚠ マウスが乗っ取られる', '⚠ MOUSE HIJACK'));
    sfx.error();
  }
  game.warned = next;
  if (active === game.hazard) return;
  game.hazard = active;
  desk.showHazard(active);
  if (active) fx.shake();
}

export function step(dt: number, pointer: { x: number; y: number }): void {
  const night = currentNight();
  game.elapsed += dt;

  for (const id of TOOL_IDS) game.cooldowns[id] = Math.max(0, game.cooldowns[id] - dt);
  game.firewallTimer = Math.max(0, game.firewallTimer - dt);
  game.cpu = Math.min(100, game.cpu + (has('overclock') ? 13.5 : 10) * dt);
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }

  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    game.spawnTimer = game.mode === 'endless'
      ? Math.max(0.8, night.spawnIntervalSec - game.elapsed * 0.008)
      : night.spawnIntervalSec;
    spawn();
  }

  if (night.hasBoss && !game.bossSpawned && game.elapsed >= night.durationSec * 0.6) {
    game.bossSpawned = true;
    spawn('boss');
    sfx.error();
    fx.shake();
    fx.banner('KERNEL_PANIC');
  }
  if (game.windows.some((w) => w.kind === 'boss' && w.frozenTimer <= 0)) {
    game.bossTimer += dt;
    if (game.bossTimer >= 6) {
      game.bossTimer = 0;
      spawn('popup');
    }
  }

  const message = night.messages[game.messagesShown];
  if (message && game.elapsed >= night.durationSec * message.at) {
    game.messagesShown++;
    desk.whisper(tr(message.text));
    sfx.whisper();
  }

  if (game.mode === 'revolt') updateHazard();

  const scheduled = game.mode === 'endless'
    ? game.elapsed >= (game.eventsFired + 1) * ENDLESS_EVENT_SEC ? endlessEvent(game.eventsFired) : null
    : night.events[game.eventsFired] && game.elapsed >= night.events[game.eventsFired].at
      ? night.events[game.eventsFired].kind
      : null;
  if (scheduled) {
    game.eventsFired++;
    trigger(scheduled);
    // 事件の直後は通常の出現を止めて、山と谷を作る
    game.spawnTimer = EVENT_LULL_SEC;
  }
  if (game.blackout > 0) {
    game.blackout -= dt;
    desk.moveLight(pointer);
    if (game.blackout <= 0) desk.setBlackout(false);
  }

  let drain = 0;
  for (const win of [...game.windows]) {
    if (!find(win.id)) continue;
    if (win.flying) {
      fly(win, dt);
      continue;
    }
    if (win.frozenTimer > 0) {
      win.frozenTimer = Math.max(0, win.frozenTimer - dt);
      if (win.frozenTimer === 0) desk.setFrozen(win, false);
      continue;
    }
    drain += win.drainRate;
    if ((win.kind === 'bomb' || win.kind === 'update') && tickFuse(win, dt)) continue;
    if (draggingId === win.id) continue;
    win.age += dt;

    if (win.kind === 'runaway') flee(win, dt, pointer);
    else if (win.kind === 'leech') {
      win.w = Math.min(360, win.w + 7 * dt);
      win.h = Math.min(240, win.h + 4.5 * dt);
      desk.place(win);
    } else if (win.kind === 'watcher') {
      desk.lookAt(win, pointer);
      if (win.age >= WATCHER_LEAVES_AFTER_SEC) {
        removeWindow(win);
        desk.whisper(t('消さないでくれて、ありがとう', 'Thank you for not deleting me.'));
      }
    }
  }

  if (game.firewallTimer <= 0) game.ram -= drain * DRAIN_SCALE * dt;

  if (game.ram / game.maxRam < 0.3) {
    game.heartTimer -= dt;
    if (game.heartTimer <= 0) {
      game.heartTimer = 0.9;
      sfx.heartbeat();
    }
  }

  if (game.ram <= 0) {
    if (has('safe_mode') && !game.safeModeUsed) {
      game.safeModeUsed = true;
      game.ram = 40;
      freezeAll(4);
      sfx.shield();
      fx.shake();
      fx.banner(t('🛟 緊急セーフモード発動', '🛟 SAFE MODE'));
      return;
    }
    game.ram = 0;
    const worst = [...game.windows].sort((a, b) => b.drainRate - a.drainRate)[0];
    crashedBy = worst ? tr(worst.title) : 'MEMORY_CORRUPTION';
    onEnd('crashed');
    return;
  }

  if (game.elapsed >= night.durationSec) onEnd('survived');
}

function freezeAll(seconds: number): void {
  for (const win of game.windows) {
    win.frozenTimer = Math.max(win.frozenTimer, seconds);
    if (win.flying) {
      win.flying = false;
      desk.setFlying(win, false);
    }
    desk.setFrozen(win, true);
  }
}

function spend(id: ToolId): void {
  game.cpu -= TOOLS[id].cost;
  game.cooldowns[id] = TOOLS[id].cooldown;
  game.targeting = null;
  desk.setTargeting(false);
}

export function useTool(id: ToolId): void {
  const tool = TOOLS[id];
  if (game.cooldowns[id] > 0 || game.cpu < tool.cost) {
    sfx.error();
    return;
  }
  if (tool.targeting) {
    game.targeting = game.targeting === id ? null : id;
    desk.setTargeting(game.targeting !== null);
    return;
  }
  spend(id);

  if (id === 'freeze') {
    freezeAll(has('cryo_freeze') ? 8 : 5);
    sfx.freeze();
  } else if (id === 'firewall') {
    game.ram = Math.min(game.maxRam, game.ram + 18);
    game.firewallTimer = 4;
    sfx.shield();
  } else if (id === 'purge') {
    for (const win of [...game.windows]) {
      if (win.kind !== 'watcher') damage(win.id, win.kind === 'popup' ? win.hp : 1, 'tool');
    }
    fx.shake();
  } else if (id === 'scan') {
    for (const win of game.windows) {
      if (win.kind === 'mimic') {
        win.revealed = true;
        desk.reveal(win);
      }
    }
    freezeAll(2);
    sfx.shield();
  }
}

export function killTarget(winId: string): void {
  spend('kill');
  damage(winId, 1, 'tool');
}

export function cancelTargeting(): void {
  game.targeting = null;
  desk.setTargeting(false);
}
