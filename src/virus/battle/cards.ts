import type { PartId } from '../maker/code';
import type { Behavior } from '../live/behaviors';

export type AttackId = 'lone' | 'popup' | 'pair' | 'worm' | 'family' | 'cloaked' | 'ransom';
export type CardId = AttackId | 'shield' | 'scan';

export interface Card {
  icon: string;
  name: string;
  cost: number;
  text: string;
}

export const CARDS: Record<CardId, Card> = {
  lone: { icon: '🦠', name: '単独犯', cost: 2, text: '相手に1匹送る' },
  popup: { icon: '🪟', name: '偽警告', cost: 3, text: '画面に偽の警告を出す' },
  pair: { icon: '👯', name: '二人組', cost: 4, text: '起こし合う2匹' },
  worm: { icon: '🐛', name: 'ワーム', cost: 4, text: '放っておくと増える' },
  family: { icon: '👪', name: '親子', cost: 5, text: '順番を誤ると大ダメージ' },
  cloaked: { icon: '👻', name: '隠れ身', cost: 5, text: '一覧に出ない' },
  ransom: { icon: '🔒', name: '身代金', cost: 6, text: '削る力が2倍' },
  shield: { icon: '🛡', name: '防壁', cost: 3, text: '次の攻撃を1回防ぐ' },
  scan: { icon: '🔍', name: '精密スキャン', cost: 5, text: '自分のPCの偽物に印' },
};

export const ATTACKS: Record<AttackId, { part: PartId; behavior?: Behavior }> = {
  lone: { part: 'lone' }, popup: { part: 'lone', behavior: 'popup' }, pair: { part: 'pair' },
  worm: { part: 'lone', behavior: 'worm' }, family: { part: 'family' }, cloaked: { part: 'cloaked' },
  ransom: { part: 'lone', behavior: 'ransom' },
};

export const isCard = (id: unknown): id is CardId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(CARDS, id);
export const isAttack = (id: CardId): id is AttackId => Object.prototype.hasOwnProperty.call(ATTACKS, id);
