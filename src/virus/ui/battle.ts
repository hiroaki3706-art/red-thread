// 対戦中の表示：時間、耐久力、電力、手札、結果。
import { CARDS } from '../battle/cards';
import { MATCH_SECONDS, type Cpu, type Fighter, type Outcome } from '../battle/engine';
import type { AttackId } from '../battle/cards';
import { formatTime } from '../online/match';
import { btn } from './html';

export interface Battle {
  me: Fighter;
  them: { hp: number; maxHp: number; threats: number };
  /** null なら人との対戦 */
  cpu: Cpu | null;
  cpuLevel: number;
  threats: { seq: number; card: AttackId }[];
  nextSeq: number;
  elapsed: number;
  result: Outcome | null;
  /** 結果で増減したコインとトロフィー */
  gain: string;
}

const bar = (who: string, key: string, hp: number, maxHp: number, note: string) =>
  `<div class="race"><span>${who}</span><progress data-live="${key}" max="${maxHp}" value="${hp}"></progress><span><span data-live="${key}-text">${Math.ceil(hp)}</span> ${note}</span></div>`;

export function battleHtml(b: Battle): string {
  const hand = b.me.hand.map((id, i) => {
    const c = CARDS[id];
    return `<button class="battle-card" data-act="card" data-id="${i}" data-cost="${c.cost}" ${b.me.energy < c.cost || b.result ? 'disabled' : ''}>
      <span class="card-cost">⚡${c.cost}</span><span class="card-icon">${c.icon}</span><b>${c.name}</b><small>${c.text}</small></button>`;
  }).join('');
  const next = CARDS[b.me.queue[0]];
  return `<div class="online battle">
    <div class="clockline">⏱ <b data-live="time">${formatTime((MATCH_SECONDS - b.elapsed) * 1000)}</b>${b.me.shield ? ' ／ 🛡 防壁あり' : ''} ／ 次の札 ${next.icon}${next.name}</div>
    ${bar('あなた', 'me', b.me.hp, b.me.maxHp, `脅威 ${b.threats.length}`)}
    ${bar(b.cpu ? `CPU Lv${b.cpuLevel}` : '相手', 'them', b.them.hp, b.them.maxHp, `脅威 ${b.cpu ? b.cpu.threats.length : b.them.threats}`)}
    <div class="energy"><span>⚡ <b data-live="energy">${Math.floor(b.me.energy)}</b>/${b.me.maxEnergy}</span><progress data-live="energybar" max="${b.me.maxEnergy}" value="${b.me.energy}"></progress></div>
    <div class="hand">${hand}</div></div>`;
}

const TITLES: Record<Outcome, string> = { win: '🏆 あなたの勝ち', lose: '💀 あなたの負け', draw: '引き分け' };

export function battleResultHtml(b: Battle, canAgain: boolean): string {
  return `<h2>${TITLES[b.result as Outcome]}</h2>
    <p class="score">残り耐久力 あなた <b>${Math.ceil(b.me.hp)}</b> ／ 相手 <b>${Math.ceil(b.them.hp)}</b></p><p>${b.gain}</p>
    <div class="row center">${canAgain ? btn('again', '', 'もう1戦', 'class="primary"') : '<p>部屋を作った人が次の試合を始めるのを待っています…</p>'}${btn('base', '', '💻 マイPC')}${btn('home', '', 'ホームへ')}</div>`;
}
