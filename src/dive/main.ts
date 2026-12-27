import './style.css';
import { isMuted, sfx, toggleMute } from '../audio';
import { createRenderer, type Spark } from './render';
import { buy, grant, newGame, price, update, UPGRADES, type Game, type Upgrade } from './sim';
import { exposed, HEIGHT, RECOVER_AT, WIDTH, type Relic } from './world';

const BEST_KEY = 'dive-best';
const IDS = Object.keys(UPGRADES) as Upgrade[];
const app = document.querySelector<HTMLDivElement>('#app')!;

let game: Game;
let sparks: Spark[] = [];
let draw: ReturnType<typeof createRenderer>;
let paused = false;
let rewards: Upgrade[] = [];
let frame = 0;
let last = 0;
let hudAt = 0;
let soundAt = 0;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const el = <T extends HTMLElement = HTMLElement>(selector: string) => app.querySelector<T>(selector)!;

function readBest(): number | null {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return value > 0 ? value : null;
  } catch (error) {
    console.warn('記録を読めませんでした', error);
    return null;
  }
}

function start(): void {
  cancelAnimationFrame(frame);
  game = newGame();
  sparks = [];
  paused = false;
  app.innerHTML = `<div class="layout">
    <canvas aria-label="海底。押している場所に泡が集まります"></canvas>
    <aside>
      <div class="money"><b id="money">0</b><span>回収額</span></div>
      <p class="hint">画面を<strong>長押し</strong>すると、泡がそこへ集まる。<br>目標は一番下の<strong>深淵の心臓</strong>。</p>
      <div class="shop">${IDS.map((id, i) => `<button type="button" data-buy="${id}"><kbd>${i + 1}</kbd><b>${UPGRADES[id].name}</b><small></small></button>`).join('')}</div>
      <ul id="relics"></ul>
      <p class="foot"><span id="time">0:00</span>
        <button type="button" data-mute>${isMuted() ? '音：切' : '音：入'}</button>
        <button type="button" data-restart>最初から</button></p>
    </aside></div><div id="overlay"></div>`;
  const canvas = el<HTMLCanvasElement>('canvas');
  draw = createRenderer(canvas);
  const point = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    game.pull = { x: ((event.clientX - box.left) / box.width) * WIDTH, y: ((event.clientY - box.top) / box.height) * HEIGHT };
  };
  canvas.addEventListener('pointerdown', (event) => { canvas.setPointerCapture(event.pointerId); point(event); });
  canvas.addEventListener('pointermove', (event) => { if (game.pull) point(event); });
  for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => { game.pull = null; });
  hud();
  last = performance.now();
  frame = requestAnimationFrame(loop);
}

function hud(): void {
  el('#money').textContent = Math.floor(game.money).toLocaleString();
  el('#time').textContent = clock(game.time);
  for (const id of IDS) {
    const button = el<HTMLButtonElement>(`[data-buy="${id}"]`);
    const full = game.levels[id] >= UPGRADES[id].max;
    button.disabled = full || game.money < price(game, id);
    button.querySelector('small')!.textContent = full ? 'これ以上は強化できない' : `${UPGRADES[id].text} ・ ${price(game, id).toLocaleString()}`;
  }
  el('#relics').innerHTML = game.world.relics.map((r) => {
    if (r.found) return `<li class="got">✔ ${r.treasure.name}</li>`;
    const ratio = exposed(game.world, r);
    // 少しでも顔を出すまでは、名前を伏せる
    return `<li>${ratio > 0.05 ? r.treasure.name : '？？？'}<i style="width:${Math.min(100, (ratio / RECOVER_AT) * 100)}%"></i></li>`;
  }).join('');
}

function burst(x: number, y: number, color: string, count: number): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 10 + Math.random() * 45;
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
  }
}

function found(relic: Relic): void {
  const color = `rgb(${relic.treasure.color.join(',')})`;
  relic.cells.filter((_, i) => i % 3 === 0).forEach((i) => burst(i % WIDTH, Math.floor(i / WIDTH), color, 1));
  sfx.morning();
  paused = true;
  game.pull = null;
  if (game.cleared) return finish();
  const open = IDS.filter((id) => game.levels[id] < UPGRADES[id].max);
  rewards = open.sort(() => Math.random() - 0.5).slice(0, 2);
  el('#overlay').innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="card">
    <p class="small">引き上げた！</p><h2 style="color:${color}">${relic.treasure.name}</h2><p>お礼を1つ選ぶ</p>
    <div class="row">${rewards.map((id) => `<button type="button" data-reward="${id}"><b>${UPGRADES[id].name}</b><small>${UPGRADES[id].text}</small></button>`).join('')}
    <button type="button" data-reward="bonus"><b>目利き</b><small>回収額がずっと ×1.3</small></button></div></div></div>`;
}

function finish(): void {
  const best = readBest();
  const isBest = best === null || game.time < best;
  if (isBest) {
    try {
      localStorage.setItem(BEST_KEY, String(game.time));
    } catch (error) {
      console.warn('記録を保存できませんでした', error);
    }
  }
  el('#overlay').innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="card">
    <h2>深淵の心臓を引き上げた</h2><p>${clock(game.time)} ・ ${isBest ? '自己ベスト！' : `自己ベスト ${clock(best!)}`}</p>
    <div class="row"><button type="button" class="primary" data-restart>もう一度潜る</button></div></div></div>`;
}

function loop(now: number): void {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!paused) {
    for (const event of update(game, dt)) {
      if (event.type === 'found') found(event.relic);
      else {
        burst(event.x, event.y, '#ffb35c', 14);
        if (now - soundAt > 250) { sfx.explode(); soundAt = now; }
      }
    }
  }
  sparks = sparks.filter((s) => (s.life -= dt * 1.4) > 0);
  sparks.forEach((s) => { s.x += s.vx * dt; s.y += s.vy * dt; });
  draw(game, sparks);
  if (now - hudAt > 200) { hud(); hudAt = now; }
  frame = requestAnimationFrame(loop);
}

function purchase(id: Upgrade): void {
  if (paused || !buy(game, id)) return;
  sfx.shield();
  hud();
}

app.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  const { reward } = button.dataset;
  if (button.dataset.buy) purchase(button.dataset.buy as Upgrade);
  else if (reward) {
    if (reward === 'bonus') game.bonus *= 1.3;
    else grant(game, reward as Upgrade);
    el('#overlay').innerHTML = '';
    paused = false;
    hud();
  } else if (button.hasAttribute('data-restart')) start();
  else if (button.hasAttribute('data-mute')) button.textContent = toggleMute() ? '音：切' : '音：入';
});

document.addEventListener('keydown', (event) => {
  const id = IDS[Number(event.key) - 1];
  if (id && !event.metaKey && !event.ctrlKey) purchase(id);
});

start();
