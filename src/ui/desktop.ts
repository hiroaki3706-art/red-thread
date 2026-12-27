// 勤務中のデスクトップ画面。毎コマの更新は要素を作り直さず差分だけ反映する。
import { isMuted } from '../audio';
import { TOOLS, TOOL_IDS, UPGRADES } from '../data';
import { currentNight, game } from '../game/state';
import { t, tr } from '../i18n';
import type { Rect } from '../logic/rules';
import { hintSeen } from '../storage';
import type { AnomalyWin, Hazard } from '../types';

const els = new Map<string, HTMLElement>();
const byId = (id: string): HTMLElement | null => document.getElementById(id);

export function bounds(): { w: number; h: number } {
  const area = byId('desktopArea');
  return area ? { w: area.clientWidth, h: area.clientHeight } : { w: window.innerWidth, h: window.innerHeight - 48 };
}

export function areaOrigin(): { x: number; y: number } {
  const rect = byId('desktopArea')?.getBoundingClientRect();
  return { x: rect?.left ?? 0, y: rect?.top ?? 0 };
}

export function trashRect(): Rect {
  const el = byId('trashBin');
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  const rect = el.getBoundingClientRect();
  const origin = areaOrigin();
  return { x: rect.left - origin.x - 12, y: rect.top - origin.y - 12, w: rect.width + 24, h: rect.height + 24 };
}

const eyeSvg = `<svg viewBox="0 0 64 40" class="watcher-svg" aria-hidden="true">
  <rect width="64" height="40" fill="#070a08"/>
  <path d="M4 20 Q32 2 60 20 Q32 38 4 20 Z" fill="#e8ece9" stroke="#ff3b4e" stroke-width="2"/>
  <circle class="watcher-pupil" cx="32" cy="20" r="7.5" fill="#111"/>
  <circle class="watcher-iris" cx="32" cy="20" r="3" fill="#ff3b4e"/>
</svg>`;

export function addWindow(win: AnomalyWin): void {
  const area = byId('winLayer');
  if (!area) return;
  const el = document.createElement('div');
  el.className = `retro-win anomaly-win kind-${win.kind}`;
  el.dataset.win = win.id;
  const extra =
    win.kind === 'popup'
      ? `<div class="win-actions"><button class="retro-btn" data-wact="trap">OK</button></div>`
      : win.kind === 'watcher'
        ? `<div class="watcher-box">${eyeSvg}</div>`
        : win.kind === 'bomb' || win.kind === 'update'
          ? `<div class="fuse"><i></i><b></b></div>`
          : '';
  const hp = win.maxHp > 1 ? `<span class="win-hp">HP ${win.hp}/${win.maxHp}</span>` : '';
  el.innerHTML = `<div class="win-titlebar"><span class="win-title">${tr(win.title)}</span>${hp}
      <button class="win-close" data-wact="close" aria-label="${t('閉じる', 'Close')}">×</button></div>
    <div class="win-body"><p>${tr(win.body)}</p>${extra}</div>`;
  el.style.zIndex = String(win.zIndex);
  els.set(win.id, el);
  area.appendChild(el);
  place(win);
}

export function place(win: AnomalyWin): void {
  const el = els.get(win.id);
  if (!el) return;
  Object.assign(el.style, {
    left: `${win.x}px`, top: `${win.y}px`, width: `${win.w}px`, height: `${win.h}px`, zIndex: String(win.zIndex),
  });
}

export function removeWindow(id: string): void {
  els.get(id)?.remove();
  els.delete(id);
}

export function flashHit(win: AnomalyWin): void {
  const el = els.get(win.id);
  if (!el) return;
  const hp = el.querySelector('.win-hp');
  if (hp) hp.textContent = `HP ${win.hp}/${win.maxHp}`;
  el.classList.add('hit-flash');
  setTimeout(() => el.classList.remove('hit-flash'), 120);
}

export const setFrozen = (win: AnomalyWin, on: boolean): void => void els.get(win.id)?.classList.toggle('frozen', on);
export const setFlying = (win: AnomalyWin, on: boolean): void => void els.get(win.id)?.classList.toggle('flying', on);
export const setDraggingClass = (win: AnomalyWin, on: boolean): void =>
  void els.get(win.id)?.classList.toggle('dragging', on);
export const setTargeting = (on: boolean): void => void byId('desktopArea')?.classList.toggle('targeting', on);
export const setTrashHot = (on: boolean): void => void byId('trashBin')?.classList.toggle('trash-hot', on);

export function reveal(win: AnomalyWin): void {
  const el = els.get(win.id);
  if (!el) return;
  el.classList.add('revealed');
  const close = el.querySelector('[data-wact="close"]');
  if (close) close.textContent = '✓';
}

export function lookAt(win: AnomalyWin, pointer: { x: number; y: number }): void {
  const el = els.get(win.id);
  if (!el) return;
  const angle = Math.atan2(pointer.y - (win.y + 70), pointer.x - (win.x + win.w / 2));
  el.querySelectorAll('.watcher-pupil, .watcher-iris').forEach((part) => {
    part.setAttribute('cx', (32 + Math.cos(angle) * 7).toFixed(1));
    part.setAttribute('cy', (20 + Math.sin(angle) * 4).toFixed(1));
  });
}

export function showHazard(hazard: Hazard | null): void {
  byId('desktopArea')?.classList.toggle('hz-jam', hazard === 'jam');
  byId('desktopArea')?.classList.toggle('hz-mirror', hazard === 'mirror');
  const label = byId('hazard');
  if (!label) return;
  label.textContent =
    hazard === 'jam'
      ? t('ゴミ箱 故障中：窓どうしをぶつけろ', 'TRASH DOWN: smash windows into each other')
      : hazard === 'mirror'
        ? t('マウス反転中：掴むと逆に動く', 'MOUSE REVERSED: grabbed windows move backwards')
        : '';
}

export function showFuse(win: AnomalyWin, total: number): void {
  const el = els.get(win.id);
  const bar = el?.querySelector<HTMLElement>('.fuse i');
  const label = el?.querySelector('.fuse b');
  if (!bar || !label) return;
  const left = Math.max(0, win.fuse / total);
  bar.style.width = `${(win.kind === 'bomb' ? left : 1 - left) * 100}%`;
  label.textContent = win.kind === 'bomb' ? `${Math.ceil(win.fuse)}` : `${Math.floor((1 - left) * 100)}%`;
}

export const setBlackout = (on: boolean): void => void byId('desktopArea')?.classList.toggle('blackout', on);

export function moveLight(pointer: { x: number; y: number }): void {
  const el = byId('dark');
  el?.style.setProperty('--lx', `${pointer.x}px`);
  el?.style.setProperty('--ly', `${pointer.y}px`);
}

/** 画面の向こうからの一言 */
export function whisper(text: string): void {
  const box = byId('whisper');
  if (!box) return;
  const line = document.createElement('div');
  line.textContent = `> ${text}`;
  box.replaceChildren(line);
  setTimeout(() => line.remove(), 4500);
}

export function shellHtml(): string {
  return `<div class="desktop-root">
    <div class="crt-overlay"></div>
    <div class="desktop-area" id="desktopArea">
      <div class="night-watermark">${tr(currentNight().title)}</div>
      <div class="win-layer" id="winLayer"></div>
      <div class="dark" id="dark"></div>
      <div class="hazard" id="hazard" role="status"></div>
      <div class="hud-score"><div id="scoreText">0</div><div class="combo" id="comboText"></div></div>
      <div class="desk-icons">
        <div class="desk-icon trash-bin" id="trashBin"><div class="icon-glyph">🗑️</div><span>${t('ゴミ箱', 'Trash')}</span></div>
        <button class="desk-icon" data-act="openlogs"><div class="icon-glyph">📁</div><span>${t('機密ログ', 'Logs')}</span></button>
        <button class="desk-icon" data-act="openmanual"><div class="icon-glyph">📖</div><span>${t('マニュアル', 'Manual')}</span></button>
      </div>
      ${hintSeen() ? '' : `<div class="hint" id="hint">${t('窓を掴んで<b>ゴミ箱へ投げろ</b>。ほかの窓に当てると巻き込める', '<b>Grab a window and fling it</b> at the trash. Hit others on the way')}</div>`}
      <div class="whisper" id="whisper" aria-live="polite"></div>
      <div id="overlay"></div>
    </div>
    <footer class="taskbar">
      <button class="retro-btn start-btn" data-act="pause">⊞<span class="start-label"> MENU</span></button>
      <div class="meter-group">
        <div class="meter-box" title="RAM"><span>RAM</span><div class="meter-track"><div class="meter-fill" id="ramFill"></div></div><b id="ramText"></b></div>
        <div class="meter-box" title="CPU"><span>CPU</span><div class="meter-track cpu"><div class="meter-fill cpu-f" id="cpuFill"></div></div><b id="cpuText"></b></div>
      </div>
      <div class="tool-hotbar">${TOOL_IDS.map((id) => {
        const tool = TOOLS[id];
        return `<button class="retro-btn tool-btn" data-act="usetool" data-tool="${id}" title="${tr(tool.desc)}" aria-label="${tool.name}">
          <span class="t-key">${tool.key}</span>${tool.icon}<span class="t-name">${tool.name}</span><small class="tool-cd"></small></button>`;
      }).join('')}</div>
      <div class="tray">
        <span class="up-icons">${game.upgrades.map((id) => `<span title="${tr(UPGRADES[id].name)}: ${tr(UPGRADES[id].desc)}">${UPGRADES[id].icon}</span>`).join('')}</span>
        <button class="retro-btn mini-btn" data-act="mute" id="muteBtn" aria-label="${t('音の切り替え', 'Toggle sound')}">${isMuted() ? '🔇' : '🔊'}</button>
        <div class="clock-box" id="shiftClock"></div>
      </div>
    </footer>
  </div>`;
}

export function clearWindows(): void {
  els.clear();
}

export function clock(): string {
  const night = currentNight();
  if (game.mode === 'endless') {
    const sec = Math.floor(game.elapsed);
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }
  const minutes = Math.floor(Math.min(1, game.elapsed / night.durationSec) * 300);
  return `AM ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function setText(id: string, text: string): void {
  const el = byId(id);
  if (el && el.textContent !== text) el.textContent = text;
}

export function updateHud(): void {
  const ratio = Math.max(0, Math.min(1, game.ram / game.maxRam));
  const ramFill = byId('ramFill');
  if (ramFill) {
    ramFill.style.width = `${ratio * 100}%`;
    const level = ratio < 0.3 ? 'crit' : ratio < 0.6 ? 'warn' : 'ok';
    ramFill.className = `meter-fill ${level} ${game.firewallTimer > 0 ? 'shielded' : ''}`;
  }
  document.querySelector('.desktop-root')?.classList.toggle('low-ram', ratio < 0.3);
  const cpuFill = byId('cpuFill');
  if (cpuFill) cpuFill.style.width = `${game.cpu}%`;
  setText('ramText', `${Math.ceil(game.ram)}%`);
  setText('cpuText', String(Math.floor(game.cpu)));
  setText('shiftClock', clock());
  setText('scoreText', game.score.toLocaleString());
  setText('comboText', game.combo > 1 ? `${game.combo} COMBO` : '');
  if (hintSeen()) byId('hint')?.remove();

  for (const id of TOOL_IDS) {
    const btn = document.querySelector<HTMLButtonElement>(`[data-tool="${id}"]`);
    if (!btn) continue;
    const cd = game.cooldowns[id];
    btn.disabled = cd > 0 || game.cpu < TOOLS[id].cost;
    btn.classList.toggle('active-tool', game.targeting === id);
    const label = btn.querySelector('.tool-cd');
    const text = cd > 0 ? `${cd.toFixed(1)}s` : `${TOOLS[id].cost}⚡`;
    if (label && label.textContent !== text) label.textContent = text;
  }
}
