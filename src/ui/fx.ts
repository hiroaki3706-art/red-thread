const PARTICLES = 14;

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const area = (): HTMLElement | null => document.getElementById('desktopArea');

function addTemp(parent: HTMLElement, el: HTMLElement, ms: number): void {
  parent.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function div(className: string, text = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  return el;
}

export function floatText(x: number, y: number, text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  const parent = area();
  if (!parent) return;
  const el = div(`desk-float ${kind}`, text);
  el.style.left = `${Math.max(4, Math.min(x, parent.clientWidth - 160))}px`;
  el.style.top = `${Math.max(4, y)}px`;
  addTemp(parent, el, 950);
}

export function banner(text: string): void {
  const parent = area();
  if (parent) addTemp(parent, div('big-banner', text), 1300);
}

/** 破片を散らす。shred は紙くず、pop は火花 */
export function burst(x: number, y: number, kind: 'shred' | 'pop'): void {
  const parent = area();
  if (!parent || reducedMotion()) return;
  for (let i = 0; i < PARTICLES; i++) {
    const el = div(`particle ${kind}`);
    const angle = (Math.PI * 2 * i) / PARTICLES;
    const dist = 40 + Math.random() * 70;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist + (kind === 'shred' ? 50 : 0)}px`);
    addTemp(parent, el, 600);
  }
}

export function blast(x: number, y: number): void {
  const parent = area();
  if (!parent || reducedMotion()) return;
  const el = div('blast');
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  addTemp(parent, el, 450);
}

export function shake(): void {
  const root = document.querySelector<HTMLElement>('.desktop-root');
  if (!root || reducedMotion()) return;
  root.classList.remove('glitching');
  void root.offsetWidth;
  root.classList.add('glitching');
  setTimeout(() => root.classList.remove('glitching'), 320);
}
