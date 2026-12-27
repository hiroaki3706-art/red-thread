// ランク。上がるほど相手は速く、賢く、守りも固くなる。
import { MAX_DEFENSE, NO_DEFENSE, type Defense, type Side } from './engine';

export interface Rank {
  icon: string;
  name: string;
  min: number;
  /** 何秒ごとに考えるか */
  pace: Record<Side, number>;
  /** CPUが使える手の幅（0〜3） */
  skill: number;
  /** 守るCPUが、侵入から気づくまでの秒数 */
  notice: number;
  /** 守るCPUの対策レベル */
  defense: number;
}

export const RANKS: Rank[] = [
  { icon: '🥉', name: 'ブロンズ', min: 0, pace: { attacker: 7, defender: 14 }, skill: 0, notice: 90, defense: 0 },
  { icon: '🥈', name: 'シルバー', min: 90, pace: { attacker: 5, defender: 12 }, skill: 1, notice: 75, defense: 0 },
  { icon: '🥇', name: 'ゴールド', min: 210, pace: { attacker: 4, defender: 11 }, skill: 1, notice: 62, defense: 0 },
  { icon: '💠', name: 'プラチナ', min: 360, pace: { attacker: 2, defender: 10 }, skill: 2, notice: 52, defense: 0 },
  { icon: '💎', name: 'ダイヤ', min: 540, pace: { attacker: 2, defender: 9 }, skill: 3, notice: 45, defense: 0 },
  { icon: '👑', name: 'マスター', min: 750, pace: { attacker: 1, defender: 8 }, skill: 3, notice: 38, defense: 1 },
];

export const rankOf = (points: number): Rank => [...RANKS].reverse().find((r) => points >= r.min) ?? RANKS[0];
export const nextRank = (points: number): Rank | null => RANKS.find((r) => r.min > points) ?? null;
export const rankName = (points: number): string => `${rankOf(points).icon} ${rankOf(points).name}`;

export function rankDefense(rank: Rank): Defense {
  const level = Math.min(MAX_DEFENSE, rank.defense);
  return { ...NO_DEFENSE, filter: level, auth: level, antivirus: level, firewall: level, encryption: level };
}

const WIN = 30;
const LOSS = -15;
const SWING = 15;

/** 勝敗で増減するポイント。格上に勝つと多く増え、格下に負けると多く減る */
export function points(won: boolean, mine: number, rival: number): number {
  const gap = Math.max(-SWING, Math.min(SWING, Math.round((rival - mine) / 20)));
  return won ? Math.max(5, WIN + gap) : Math.min(-5, LOSS + gap);
}
