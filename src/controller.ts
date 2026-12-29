// 画面の切り替えと、夜の開始・終了の流れ。
import { isMuted, sfx, toggleMute } from './audio';
import { NIGHTS, UPGRADE_IDS } from './data';
import * as engine from './game/engine';
import { currentNight, game, meta } from './game/state';
import { toggleLang } from './i18n';
import { createRng, dateKey, dateSeed, nightRank, shuffled } from './logic/rules';
import { track } from './metrics';
import { share, shareText } from './share';
import { loadRun, saveMeta, saveRun } from './storage';
import type { Ending, Mode, ToolId, UpgradeId } from './types';
import * as desk from './ui/desktop';
import * as screens from './ui/screens';
import { toast } from './ui/toast';

type Screen = 'title' | 'desktop' | 'nightClear' | 'draft' | 'choice' | 'ending' | 'daily' | 'revoltClear' | 'bsod';
export type Overlay = 'none' | 'pause' | 'logs' | 'manual';

const app = document.getElementById('app') as HTMLElement;
export let screen: Screen = 'title';
export let overlay: Overlay = 'none';
export const pointer = { x: 640, y: 400 };

let rafId = 0;
let lastFrame = 0;
let nightStartScore = 0;
let nightStartWatchers = { kills: 0, seen: 0 };
let ending: Ending | null = null;

export const isPlaying = (): boolean => screen === 'desktop' && overlay === 'none';

function show(next: Screen, html: string): void {
  screen = next;
  overlay = 'none';
  app.innerHTML = html;
}

export function showTitle(): void {
  cancelAnimationFrame(rafId);
  show('title', screens.titleHtml(loadRun(), dateKey(new Date())));
}

export function setOverlay(next: Overlay): void {
  // 勤務中にログや遊び方を閉じたら、急に再開せず一時停止に戻す
  if (screen === 'desktop' && next === 'none' && (overlay === 'logs' || overlay === 'manual')) next = 'pause';
  overlay = next;
  const box = document.getElementById('overlay');
  if (box) {
    box.innerHTML =
      next === 'pause' ? screens.pauseHtml() : next === 'logs' ? screens.logsHtml() : next === 'manual' ? screens.manualHtml() : '';
  }
}

function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (screen !== 'desktop') return;
  if (overlay === 'none') engine.step(dt, pointer);
  if (screen !== 'desktop') return;
  desk.updateHud();
  rafId = requestAnimationFrame(frame);
}

function startNight(): void {
  cancelAnimationFrame(rafId);
  nightStartScore = game.score;
  nightStartWatchers = { kills: game.watcherKills, seen: game.watcherSeen };
  if (game.mode === 'campaign') {
    saveRun({
      night: game.night, upgrades: [...game.upgrades], score: game.score,
      watcherKills: game.watcherKills, watcherSeen: game.watcherSeen,
    });
  }
  engine.resetNight();
  desk.clearWindows();
  show('desktop', desk.shellHtml());
  engine.spawn('popup');
  desk.updateHud();
  lastFrame = performance.now();
  rafId = requestAnimationFrame(frame);
}

function start(mode: Mode): void {
  Object.assign(game, { mode, night: 1, upgrades: [], score: 0, watcherKills: 0, watcherSeen: 0 });
  game.random = Math.random;
  if (mode === 'revolt') game.upgrades = shuffled(UPGRADE_IDS, Math.random).slice(0, 3);
  if (mode === 'daily') {
    game.dailyKey = dateKey(new Date());
    game.random = createRng(dateSeed(game.dailyKey));
    game.upgrades = shuffled(UPGRADE_IDS, game.random).slice(0, 2);
  }
  sfx.boot();
  track('night-shift', 'start', mode);
  startNight();
}

function resume(): void {
  const run = loadRun();
  if (!run) return showTitle();
  Object.assign(game, {
    mode: 'campaign', night: run.night, upgrades: [...run.upgrades], score: run.score,
    watcherKills: run.watcherKills, watcherSeen: run.watcherSeen, random: Math.random,
  });
  sfx.boot();
  track('night-shift', 'start', 'continue');
  startNight();
}

function retry(): void {
  if (game.mode !== 'campaign') return start(game.mode);
  Object.assign(game, { score: nightStartScore, watcherKills: nightStartWatchers.kills, watcherSeen: nightStartWatchers.seen });
  startNight();
}

function record(): void {
  meta.bestScore = Math.max(meta.bestScore, game.score);
  if (game.mode === 'endless') meta.bestEndlessSec = Math.max(meta.bestEndlessSec, Math.floor(game.elapsed));
  if (game.mode === 'daily' && (meta.daily?.date !== game.dailyKey || game.score > meta.daily.score)) {
    meta.daily = { date: game.dailyKey, score: game.score };
  }
  saveMeta(meta);
}

engine.setEndHandler((outcome) => {
  cancelAnimationFrame(rafId);
  ending = null;
  const survived = outcome === 'survived';
  if (survived) sfx.morning();
  else sfx.bsod();

  if (game.mode === 'daily') {
    record();
    if (survived) track('night-shift', 'night_clear', 'daily');
    show('daily', screens.dailyResultHtml(survived));
    return;
  }
  if (!survived) {
    record();
    show('bsod', screens.bsodHtml(engine.crashedBy, desk.clock()));
    return;
  }
  if (game.mode === 'revolt') {
    meta.revoltCleared = true;
    record();
    track('night-shift', 'night_clear', 'revolt');
    show('revoltClear', screens.revoltClearHtml());
    return;
  }
  const rank = nightRank(game.ram / game.maxRam, game.mistakes);
  const bonus = Math.ceil(game.ram) * 10;
  game.score += bonus;
  if (!meta.unlockedLogs.includes(game.night)) meta.unlockedLogs.push(game.night);
  meta.bestNight = Math.max(meta.bestNight, game.night);
  record();
  track('night-shift', 'night_clear', `night-${game.night}`);
  show('nightClear', screens.nightClearHtml(rank, bonus));
});

function draft(): void {
  const pool = UPGRADE_IDS.filter((id) => !game.upgrades.includes(id));
  show('draft', screens.draftHtml(shuffled(pool, Math.random).slice(0, 3)));
}

function finish(chosen: Ending): void {
  ending = chosen;
  meta.wins++;
  if (!meta.endings.includes(chosen)) meta.endings.push(chosen);
  record();
  saveRun(null);
  sfx.morning();
  show('ending', screens.endingHtml(chosen));
}

export function toggleSound(): void {
  toggleMute();
  const btn = document.getElementById('muteBtn');
  if (btn) btn.textContent = isMuted() ? '🔇' : '🔊';
}

export function act(name: string, data: DOMStringMap): void {
  switch (name) {
    case 'start': return start('campaign');
    case 'daily': return start('daily');
    case 'endless': return start('endless');
    case 'revolt':
      if (meta.endings.length > 0) start('revolt');
      return;
    case 'continue': return resume();
    case 'retry': return retry();
    case 'toboot': return showTitle();
    case 'pause': return setOverlay(overlay === 'none' ? 'pause' : 'none');
    case 'resume': return setOverlay('none');
    case 'openlogs': return setOverlay('logs');
    case 'openmanual': return setOverlay('manual');
    case 'closeapp': return setOverlay('none');
    case 'mute': return toggleSound();
    case 'lang':
      toggleLang();
      return showTitle();
    case 'usetool':
      if (isPlaying()) engine.useTool(data.tool as ToolId);
      return;
    case 'todraft':
      // 最終夜の次は常駐ソフトではなく結末を選ぶ
      return game.night >= NIGHTS.length ? show('choice', screens.choiceHtml()) : draft();
    case 'pickupgrade':
      game.upgrades.push(data.uid as UpgradeId);
      game.night++;
      sfx.boot();
      return startNight();
    case 'ending': return finish(data.ending as Ending);
    case 'share':
      void share(shareText(ending)).then(toast);
      return;
  }
}

/** 別のタブに移ったら一時停止して、こっそり呼びかける */
export function handleVisibility(hidden: boolean): void {
  const title = document.title;
  if (hidden && screen === 'desktop') {
    if (overlay === 'none') setOverlay('pause');
    if (currentNight().messages.length > 0) {
      document.title = '👁 …';
      document.addEventListener('visibilitychange', () => (document.title = title), { once: true });
    }
  }
}
