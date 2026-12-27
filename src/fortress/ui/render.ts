// 盤面の描画。上から少し斜めに見た、サーバールームの見取り図。
import { visible, type Battle, type Effect, type Structure, type Unit } from '../game/battle';
import { BUILDINGS, GRID, UNITS } from '../game/content';

export interface Scene {
  battle: Battle;
  /** 攻める側の画面では、罠は見えず、ハニーポットはデータ庫に見える */
  attackerView: boolean;
  selected: number;
  /** 置ける・送り込めるマスを光らせる */
  highlight: ((x: number, y: number) => boolean) | null;
  range: { x: number; y: number; r: number } | null;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Beam { x: number; y: number; tx: number; ty: number; life: number; color: string }
interface Ring { x: number; y: number; r: number; life: number; color: string }

const COLORS: Record<string, [string, string]> = {
  core: ['#4f8cff', '#24457f'], vault: ['#f2c14e', '#7a5c16'], firewall: ['#ff7a3d', '#8a3310'], antivirus: ['#4ade80', '#17663a'],
  edr: ['#22d3ee', '#0e5b69'], ids: ['#c084fc', '#57308a'], honeypot: ['#f2c14e', '#7a5c16'], sandbox: ['#94a3b8', '#3b4658'],
};
const UNIT_COLORS: Record<string, string> = { worm: '#a3e635', trojan: '#fb923c', spyware: '#e879f9', ransom: '#f87171', ddos: '#38bdf8' };

export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  let particles: Particle[] = [];
  let beams: Beam[] = [];
  let rings: Ring[] = [];
  let cell = 40;

  const fit = () => {
    const size = canvas.clientWidth;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(size * ratio)) {
      canvas.width = Math.round(size * ratio);
      canvas.height = Math.round(size * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cell = size / GRID;
  };
  const center = (v: number) => (v + 0.5) * cell;

  function burst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.4 + Math.random() * 0.5, color, size: 2 + Math.random() * 3 });
    }
    particles = particles.slice(-260);
  }

  /** この1コマの出来事を、光や破片にする */
  function emit(effects: Effect[]): void {
    for (const e of effects) {
      if (e.kind === 'shot') beams.push({ x: e.x, y: e.y, tx: e.tx as number, ty: e.ty as number, life: 0.18, color: '#7dffb3' });
      else if (e.kind === 'hit') { beams.push({ x: e.x, y: e.y, tx: e.tx as number, ty: e.ty as number, life: 0.14, color: '#ff5d73' }); burst(e.tx as number, e.ty as number, '#ffb4a2', 2, 1.2); }
      else if (e.kind === 'boom') { burst(e.x, e.y, '#ffb000', 22, 2.6); rings.push({ x: e.x, y: e.y, r: 0.9, life: 0.4, color: '#ffb000' }); }
      else if (e.kind === 'trap') { burst(e.x, e.y, '#c4f1ff', 30, 3); rings.push({ x: e.x, y: e.y, r: 1.4, life: 0.6, color: '#8be9ff' }); }
      else if (e.kind === 'spawn') rings.push({ x: e.x, y: e.y, r: 0.6, life: 0.35, color: '#ff5d73' });
      else rings.push({ x: e.x, y: e.y, r: 1.6, life: 0.8, color: e.kind === 'zeroday' ? '#ffe66d' : '#ff5d73' });
    }
    beams = beams.slice(-60);
  }

  function board(scene: Scene, time: number): void {
    const size = cell * GRID;
    ctx.fillStyle = '#0a111f';
    ctx.fillRect(0, 0, size, size);
    // 外周はインターネット側
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const edge = x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1;
        ctx.fillStyle = edge ? '#111a2e' : (x + y) % 2 ? '#14233c' : '#162844';
        ctx.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        if (scene.highlight?.(x, y)) {
          ctx.fillStyle = `rgba(88,166,255,${0.16 + 0.1 * Math.sin(time * 4)})`;
          ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
          ctx.strokeStyle = 'rgba(122,190,255,.7)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
        }
      }
    }
    ctx.strokeStyle = '#2f81f755';
    ctx.lineWidth = 2;
    ctx.strokeRect(cell, cell, size - cell * 2, size - cell * 2);
    ctx.fillStyle = '#6b83b0';
    ctx.font = `${Math.max(9, cell * 0.22)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('— インターネット —', size / 2, cell * 0.5);
  }

  /** 管理サーバーからのLANケーブルと、流れる通信 */
  function cables(list: Structure[], time: number): void {
    const core = list.find((s) => s.type === 'core');
    if (!core) return;
    list.filter((s) => s.hp > 0 && s.type !== 'firewall' && s.type !== 'sandbox' && s !== core).forEach((s, i) => {
      const [ax, ay, bx, by] = [center(core.x), center(core.y), center(s.x), center(s.y)];
      ctx.strokeStyle = '#2b4a78';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      const t = (time * 0.6 + i * 0.37) % 1;
      const across = Math.abs(bx - ax);
      const along = t * (across + Math.abs(by - ay));
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect((along < across ? ax + Math.sign(bx - ax) * along : bx) - 1.5, (along < across ? ay : ay + Math.sign(by - ay) * (along - across)) - 1.5, 3, 3);
    });
  }

  function box(x: number, y: number, w: number, depth: number, top: string, side: string): void {
    ctx.fillStyle = '#0006';
    ctx.fillRect(x - w / 2 + 3, y - w / 2 + 5, w, w);
    ctx.fillStyle = side;
    ctx.fillRect(x - w / 2, y - w / 2, w, w);
    ctx.fillStyle = top;
    ctx.fillRect(x - w / 2, y - w / 2 - depth, w, w);
    ctx.strokeStyle = '#ffffff44';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - w / 2 + 0.5, y - w / 2 - depth + 0.5, w - 1, w - 1);
  }

  function structure(s: Structure, scene: Scene, time: number): void {
    const x = center(s.x);
    const y = center(s.y);
    const type = scene.attackerView && s.type === 'honeypot' ? 'vault' : s.type;
    if (s.type === 'sandbox' && (scene.attackerView || s.hp <= 0)) return;
    if (s.hp <= 0) {
      ctx.fillStyle = '#2a2320';
      for (let i = 0; i < 6; i++) ctx.fillRect(x + ((i * 37) % 17 - 8) * cell * 0.03, y + ((i * 53) % 13 - 6) * cell * 0.03, cell * 0.16, cell * 0.1);
      ctx.fillStyle = `rgba(160,160,170,${0.18 + 0.1 * Math.sin(time * 3 + s.id)})`;
      ctx.beginPath();
      ctx.arc(x + Math.sin(time + s.id) * 3, y - cell * 0.25 - ((time * 8 + s.id * 5) % (cell * 0.4)), cell * 0.13, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const [top, side] = COLORS[type];
    const off = s.offUntil > scene.battle.tick;
    if (type === 'firewall') {
      box(x, y, cell * 0.86, cell * 0.14, side, '#4a1c08');
      ctx.fillStyle = top;
      for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) ctx.fillRect(x - cell * 0.36 + col * cell * 0.37 + (row % 2) * cell * 0.08, y - cell * 0.5 + row * cell * 0.24, cell * 0.3, cell * 0.17);
    } else if (type === 'sandbox') {
      ctx.strokeStyle = top;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x - cell * 0.35, y - cell * 0.35, cell * 0.7, cell * 0.7);
      ctx.setLineDash([]);
    } else {
      const w = type === 'core' ? cell * 0.9 : cell * 0.74;
      const depth = (type === 'core' ? 0.24 : 0.16) * cell;
      box(x, y, w, depth, off ? '#596273' : top, off ? '#2e3440' : side);
      // ランプ
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = off ? '#444' : Math.sin(time * 6 + i * 2 + s.id) > 0 ? '#e7ffef' : '#0b1220';
        ctx.fillRect(x - w / 2 + 5 + i * (w - 10) / 4, y + w / 2 - depth * 0.7, 3, 3);
      }
    }
    if (type === 'antivirus' && !off) {
      ctx.strokeStyle = '#7dffb388';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - cell * 0.16);
      ctx.lineTo(x + Math.cos(time * 2 + s.id) * cell * 0.55, y - cell * 0.16 + Math.sin(time * 2 + s.id) * cell * 0.55);
      ctx.stroke();
    }
    if (type !== 'firewall' && type !== 'sandbox') {
      ctx.font = `${cell * 0.4}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(BUILDINGS[type].icon, x, y - cell * 0.18);
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(8, cell * 0.2)}px system-ui, sans-serif`;
      ctx.fillText('★'.repeat(s.level), x, y + cell * 0.2);
    }
    if (off) ctx.fillText('⚡', x + cell * 0.3, y - cell * 0.45);
    if (s.hp < s.max) bar(x, y - cell * 0.56, s.hp / s.max, '#4ade80');
    if (scene.selected === s.id) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - cell / 2 + 1, y - cell / 2 + 1, cell - 2, cell - 2);
    }
  }

  function bar(x: number, y: number, ratio: number, color: string): void {
    ctx.fillStyle = '#000a';
    ctx.fillRect(x - cell * 0.35, y, cell * 0.7, 4);
    ctx.fillStyle = ratio < 0.35 ? '#f87171' : color;
    ctx.fillRect(x - cell * 0.35, y, cell * 0.7 * Math.max(0, ratio), 4);
  }

  function unit(u: Unit, scene: Scene, x: number, y: number, time: number): void {
    const px = center(x);
    const py = center(y) + Math.sin(time * 10 + u.id) * 1.5;
    ctx.globalAlpha = visible(scene.battle, u) ? 1 : 0.45;
    ctx.fillStyle = '#0006';
    ctx.beginPath();
    ctx.ellipse(px, py + cell * 0.24, cell * 0.24, cell * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = UNIT_COLORS[u.type];
    ctx.beginPath();
    ctx.arc(px, py, cell * (u.type === 'worm' ? 0.22 : 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${cell * (u.type === 'worm' ? 0.28 : 0.36)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(UNITS[u.type].icon, px, py);
    ctx.globalAlpha = 1;
    if (u.hp < u.max) bar(px, py - cell * 0.42, u.hp / u.max, '#fca5a5');
  }

  function draw(scene: Scene, time: number, dt: number, at: (u: Unit) => [number, number]): void {
    fit();
    board(scene, time);
    const list = [...scene.battle.structures].sort((a, b) => a.y - b.y);
    cables(list, time);
    list.forEach((s) => structure(s, scene, time));
    if (scene.range) {
      ctx.strokeStyle = '#7dffb3aa';
      ctx.fillStyle = '#7dffb314';
      ctx.beginPath();
      ctx.arc(center(scene.range.x), center(scene.range.y), scene.range.r * cell, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    scene.battle.units.forEach((u) => unit(u, scene, ...at(u), time));
    beams = beams.filter((b) => (b.life -= dt) > 0);
    beams.forEach((b) => {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(center(b.x), center(b.y));
      ctx.lineTo(center(b.tx), center(b.ty));
      ctx.stroke();
    });
    rings = rings.filter((r) => (r.life -= dt) > 0);
    rings.forEach((r) => {
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(center(r.x), center(r.y), r.r * cell * (1.2 - r.life), 0, Math.PI * 2);
      ctx.stroke();
    });
    particles = particles.filter((p) => (p.life += dt) < p.max);
    particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.fillRect(center(p.x), center(p.y), p.size, p.size);
    });
    ctx.globalAlpha = 1;
  }

  const cellAt = (event: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [Math.floor(((event.clientX - box.left) / box.width) * GRID), Math.floor(((event.clientY - box.top) / box.height) * GRID)];
  };
  const reset = () => { particles = []; beams = []; rings = []; };

  return { draw, emit, cellAt, reset };
}
