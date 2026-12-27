// 通信の切断とホームへの移動。
import { ctx } from './state';
import { clearPopups } from './effects';

export function leave(): void {
  ctx.session++;
  ctx.link?.close();
  ctx.link = null;
  clearPopups();
}

export function goHome(notice = ''): void {
  leave();
  ctx.screen = { name: 'home', notice };
  history.replaceState(null, '', location.pathname + location.search);
}
