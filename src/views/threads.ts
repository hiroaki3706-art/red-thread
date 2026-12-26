import type { CaseData } from '../types';

export interface LiveThread {
  fromId: string;
  x: number;
  y: number;
}

function pinCenter(canvas: HTMLElement, cardId: string): { x: number; y: number } | null {
  const pin = canvas.querySelector<HTMLElement>(`[data-pin="${cardId}"]`);
  if (!pin) return null;
  const base = canvas.getBoundingClientRect();
  const rect = pin.getBoundingClientRect();
  return { x: rect.left - base.left + rect.width / 2, y: rect.top - base.top + rect.height / 2 };
}

export function drawThreads(c: CaseData, selectedId: string | null, live?: LiveThread): void {
  const canvas = document.getElementById('boardCanvas');
  const svg = document.getElementById('threadLayer');
  if (!canvas || !svg) return;

  const parts: string[] = [];
  for (const pair of c.contradictions) {
    if (!pair.solved) continue;
    const a = pinCenter(canvas, pair.cardA);
    const b = pinCenter(canvas, pair.cardB);
    if (!a || !b) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + 14;
    parts.push(
      `<path d="M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}" class="red-thread solved-thread" />`,
      `<circle cx="${mx}" cy="${my - 4}" r="11" class="thread-knot" />`,
      `<text x="${mx}" y="${my}" class="thread-label">!</text>`,
    );
  }

  if (live) {
    const from = pinCenter(canvas, live.fromId);
    if (from) {
      parts.push(`<line x1="${from.x}" y1="${from.y}" x2="${live.x}" y2="${live.y}" class="red-thread live-thread" />`);
    }
  } else if (selectedId) {
    const at = pinCenter(canvas, selectedId);
    if (at) parts.push(`<circle cx="${at.x}" cy="${at.y}" r="13" class="pin-halo" />`);
  }

  svg.innerHTML = parts.join('');
}
