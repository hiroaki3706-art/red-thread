// 社内ネットワークの構成図。攻撃中は侵入の状況、自分の画面では守りの強さを重ねる。
import { exists, reachable, type Battle, type Defense } from '../game/battle';
import { HOSTS, HOST_IDS, INTERNET_FACING, LINKS, MAX_LEVEL, type HostId } from '../game/content';

import { hostArt } from './art';

const AT: Record<HostId, [number, number]> = {
  web: [285, 115], mail: [285, 305], vpn: [285, 495], pc: [500, 400], file: [620, 165], decoy: [620, 530], admin: [845, 420], db: [860, 165],
};
const NET: [number, number] = [70, 305];
const ZONES = [
  { x: 8, w: 145, name: 'インターネット' }, { x: 180, w: 210, name: 'DMZ(公開区画)' },
  { x: 410, w: 305, name: '社内LAN' }, { x: 735, w: 257, name: '重要区画' },
];

export interface MapView {
  mode: 'own' | 'raid';
  defense: Defense;
  battle: Battle | null;
  selected: HostId | '';
  /** 直前に操作した機器(通信を流して見せる) */
  active: HostId | '';
  /** 自分が攻めている最中なら true(記録の再生は false) */
  attacking: boolean;
  /** 緊急対応で、直前に通信が来た機器 */
  target?: HostId | '';
}

const cut = (d: Defense, from: HostId, to: HostId) =>
  (from === 'pc' && to === 'admin' && d.controls.firewall >= 2) || (from === 'file' && to === 'db' && d.controls.firewall >= 3);

const line = ([x1, y1]: [number, number], [x2, y2]: [number, number], cls: string) => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

const pips = (n: number, x: number, y: number, label: string) =>
  `<text class="pip-label" x="${x}" y="${y + 9}">${label}</text>${Array.from({ length: MAX_LEVEL }, (_, i) =>
    `<rect class="pip ${i < n ? 'on' : ''}" x="${x + 24 + i * 12}" y="${y}" width="9" height="9" rx="1.5"/>`).join('')}`;

export function mapSvg(v: MapView): string {
  const b = v.battle;
  const hosts = b?.world.hosts ?? HOSTS;
  const links = b?.world.links ?? LINKS;
  const shown = HOST_IDS.filter((h) => exists(v.defense, h));
  const wires = [
    ...INTERNET_FACING.map((to) => ({ a: NET, b: AT[to], from: '' as const, to })),
    ...shown.flatMap((from) => links[from].filter((to) => shown.includes(to)).map((to) => ({ a: AT[from], b: AT[to], from, to }))),
  ].map(({ a, b: end, from, to }) => {
    if (from && cut(v.defense, from, to)) return v.mode === 'own' ? line(a, end, 'wire cut') : line(a, end, 'wire');
    const owned = b && (!from || b.access[from] > 0) && b.access[to] > 0;
    const live = b && v.active === to && (!from || b.access[from] > 0);
    return line(a, end, `wire ${owned ? 'owned' : ''} ${live ? 'live' : ''}`);
  }).join('');

  const nodes = shown.map((id) => {
    const [x, y] = AT[id];
    const h = hosts[id];
    const access = b?.access[id] ?? 0;
    const cls = ['node', v.selected === id ? 'selected' : '', access === 2 ? 'root' : access ? 'user' : '',
      b?.isolated.includes(id) ? 'isolated' : b && v.attacking && !reachable(b, id) ? 'far' : '', id === 'decoy' && v.mode === 'own' ? 'trap' : '', v.target === id ? 'target' : ''].join(' ');
    const state = !b ? '' : b.isolated.includes(id) ? '隔離中' : b.encrypted.includes(id) ? '暗号化' : b.taken.includes(id) ? '持ち出し済' : access === 2 ? '管理者' : access ? '侵入中' : b.scanned.includes(id) ? `${h.ports.length}ポート開放` : '';
    const own = v.mode === 'own' && id !== 'decoy' ? pips(v.defense.patch[id], x - 62, y + 62, '修正') + pips(v.defense.password[id], x + 4, y + 62, '鍵') : '';
    return `<g class="${cls}" data-act="host" data-id="${id}" tabindex="0" role="button" aria-label="${h.name}">
      <rect class="box" x="${x - 66}" y="${y - 52}" width="132" height="108" rx="10"/>
      <g transform="translate(${x - 32} ${y - 48})">${hostArt(id)}</g>
      <text class="name" x="${x}" y="${y + 31}">${h.name}</text><text class="ip" x="${x}" y="${y + 48}">${id} ・ ${h.ip}</text>
      ${state ? `<rect class="tagbox" x="${x - 46}" y="${y - 66}" width="92" height="22" rx="11"/><text class="tag" x="${x}" y="${y - 50}">${state}</text>` : ''}${own}</g>`;
  }).join('');

  return `<svg class="map" viewBox="0 0 1000 610" preserveAspectRatio="xMidYMid meet">
    ${ZONES.map((z) => `<rect class="zone" x="${z.x}" y="8" width="${z.w}" height="594" rx="12"/><text class="zone-name" x="${z.x + z.w / 2}" y="32">${z.name}</text>`).join('')}
    ${wires}<g class="you" transform="translate(${NET[0] - 40} ${NET[1] - 44}) scale(1.25)">${hostArt('attacker')}</g>
    <text class="name" x="${NET[0]}" y="${NET[1] + 58}">${v.attacking ? 'あなたの端末' : '外部の攻撃者'}</text>${nodes}</svg>`;
}
