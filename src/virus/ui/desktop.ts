// 広い画面では、ウィンドウを開いて動かせるデスクトップにする。
export const WIDE = '(min-width: 900px)';
export interface Point { x: number; y: number }

export const defaultPoint = (index: number): Point => ({ x: 110 + (index % 4) * 70, y: 10 + (index % 4) * 40 });

/** タイトルバーをつかんで動かす。位置は save で覚えておく */
export function enableDrag(root: HTMLElement, save: (key: string, point: Point) => void): void {
  root.addEventListener('pointerdown', (ev) => {
    const bar = (ev.target as HTMLElement).closest('.desktop .titlebar');
    if (!bar || (ev.target as HTMLElement).closest('button')) return;
    const win = bar.closest<HTMLElement>('[data-win]');
    const desk = win?.parentElement;
    if (!win || !desk) return;
    const startX = ev.clientX - win.offsetLeft;
    const startY = ev.clientY - win.offsetTop;
    const move = (e: PointerEvent) => {
      const point = {
        x: Math.max(0, Math.min(desk.clientWidth - 80, e.clientX - startX)),
        y: Math.max(0, Math.min(desk.clientHeight - 30, e.clientY - startY)),
      };
      win.style.left = `${point.x}px`;
      win.style.top = `${point.y}px`;
      save(win.dataset.win as string, point);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
}
