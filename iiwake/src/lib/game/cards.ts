import { HAND_BOLD_COUNT, HAND_NORMAL_COUNT } from './constants';
import type { Card, CardKind } from './types';

export const CARDS: readonly Card[] = [
  { id: 'train', kind: 'normal', label: '電車遅延', hint: '手堅い。証明を求められがち' },
  { id: 'sick', kind: 'normal', label: '体調不良', hint: '同情を誘える。症状は一貫させて' },
  { id: 'phone', kind: 'normal', label: 'スマホの不具合', hint: '機械のせいにする' },
  { id: 'miscom', kind: 'normal', label: '連絡ミス', hint: 'どこかで行き違いがあった' },
  { id: 'family', kind: 'normal', label: '急な家庭の事情', hint: '深く聞かれにくい' },
  { id: 'doppel', kind: 'bold', label: 'ドッペルゲンガー', hint: 'それは私ではありません' },
  { id: 'amnesia', kind: 'bold', label: '記憶喪失', hint: '何も覚えていない' },
  { id: 'yours', kind: 'bold', label: '実はあなたの勘違い', hint: '攻めに転じる' },
  { id: 'secret', kind: 'bold', label: '重大な秘密を守っていた', hint: 'あなたのためでした' },
  { id: 'miracle', kind: 'bold', label: '奇跡の偶然', hint: '信じがたいことが起きた' },
];

export function findCard(id: string): Card | undefined {
  return CARDS.find((card) => card.id === id);
}

export function cardsByIds(ids: readonly string[]): Card[] {
  return ids.flatMap((id) => findCard(id) ?? []);
}

function pick(kind: CardKind, count: number, random: () => number): string[] {
  const pool = CARDS.filter((card) => card.kind === kind).map((card) => card.id);
  return Array.from({ length: count }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
}

export function dealHand(random: () => number = Math.random): string[] {
  return [...pick('normal', HAND_NORMAL_COUNT, random), ...pick('bold', HAND_BOLD_COUNT, random)];
}
