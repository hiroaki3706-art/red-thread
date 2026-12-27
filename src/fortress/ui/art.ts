// このゲームのために描いた絵(すべて線と図形のSVG)。色は CSS の変数で切り替える。
import type { HostId } from '../game/content';

const frame = (body: string) => `<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
/** 3段のラック型サーバー */
const rack = (y: number) => [0, 13, 26].map((d) =>
  `<rect x="8" y="${y + d}" width="34" height="11" rx="2" fill="var(--metal)"/><path d="M13 ${y + d + 5.5}h12"/><circle cx="36" cy="${y + d + 5.5}" r="1.6" class="led"/>`).join('');

const ICONS: Record<HostId | 'attacker', string> = {
  web: `${rack(12)}<circle cx="46" cy="42" r="13" fill="var(--screen)"/><path d="M33 42h26M46 29c-9 8-9 18 0 26M46 29c9 8 9 18 0 26"/>`,
  mail: `${rack(12)}<rect x="31" y="33" width="29" height="20" rx="2" fill="var(--screen)"/><path d="M31 35l14.5 11L60 35"/>`,
  vpn: `<path d="M16 26V12M48 26V12"/><rect x="6" y="26" width="52" height="22" rx="4" fill="var(--metal)"/><path d="M13 37h3M21 37h3M29 37h3"/>
    <rect x="38" y="36" width="13" height="9" rx="1.5" fill="var(--screen)"/><path d="M40.5 36v-3a4 4 0 018 0v3M10 52h6M48 52h6"/>`,
  pc: `<rect x="5" y="10" width="40" height="28" rx="3" fill="var(--screen)"/><path d="M11 18h14M11 24h22M11 30h9M19 46h12M25 38v8"/>
    <rect x="48" y="14" width="12" height="36" rx="2" fill="var(--metal)"/><circle cx="54" cy="22" r="2" class="led"/><path d="M51 30h6M51 34h6M8 53h34"/>`,
  file: `${rack(8)}<path d="M29 36h11l4 4h16v18H29z" fill="var(--screen)"/><path d="M29 45h31"/>`,
  admin: `<rect x="11" y="13" width="42" height="29" rx="3" fill="var(--screen)"/><path d="M4 50h56l-5-8H9z" fill="var(--metal)"/>
    <circle cx="27" cy="27" r="6"/><path d="M33 27h13M42 27v6M46 27v4"/>`,
  db: `<path d="M12 15v34c0 5 9 8 20 8s20-3 20-8V15" fill="var(--metal)"/><ellipse cx="32" cy="15" rx="20" ry="8" fill="var(--screen)"/>
    <path d="M12 27c0 5 9 8 20 8s20-3 20-8M12 39c0 5 9 8 20 8s20-3 20-8"/><circle cx="44" cy="49" r="1.6" class="led"/>`,
  decoy: `<rect x="14" y="8" width="30" height="48" rx="3" fill="var(--metal)"/><path d="M20 15h18M20 21h18M20 27h10"/><circle cx="29" cy="47" r="3"/>
    <path d="M44 20l12 4v12M50 44c6 0 8 4 8 8H44"/>`,
  attacker: `<path d="M14 40c0-20 8-30 18-30s18 10 18 30l-6-5-12 3-12-3z" fill="var(--metal)"/><path d="M23 27c2-5 16-5 18 0-1 8-5 11-9 11s-8-3-9-11z" fill="#04070b"/>
    <path d="M27 29h3M34 29h3"/><path d="M8 56l6-12h36l6 12z" fill="var(--screen)"/><path d="M18 50h28"/>`,
};

export const hostArt = (id: HostId | 'attacker') => frame(ICONS[id]);
export const icon = (id: HostId, size = 34) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">${hostArt(id)}</svg>`;

/** リーグの記章: 六角形に、順位の数だけ線を重ねる */
export const badge = (color: string, rank: number, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1l10 5.5v11L12 23 2 17.5v-11z" fill="${color}22" stroke="${color}" stroke-width="2"/>${
    Array.from({ length: Math.min(3, (rank % 3) + 1) }, (_, i) => `<path d="M7 ${15 - i * 4}l5-3 5 3" fill="none" stroke="${color}" stroke-width="2"/>`).join('')
  }${rank >= 3 ? `<circle cx="12" cy="19" r="1.8" fill="${color}"/>` : ''}</svg>`;

export const logo = `<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2l12 4v9c0 8-5 13-12 15C9 28 4 23 4 15V6z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M11 12l5 4-5 4M17 21h6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

export const star = (on: boolean) =>
  `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/></svg>`;
export const stars = (n: number) => `<span class="stars" aria-label="星${n}">${[0, 1, 2].map((i) => star(i < n)).join('')}</span>`;
