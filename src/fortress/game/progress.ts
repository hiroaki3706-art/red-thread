// レベルと解放、実績。
import type { Player } from './rules';

const THRESHOLDS = [0, 100, 300, 600, 1000, 1500, 2200, 3000, 4000, 5200];
export const levelOf = (xp: number) => THRESHOLDS.filter((t) => xp >= t).length;
export const nextLevelXp = (xp: number): number | null => THRESHOLDS.find((t) => t > xp) ?? null;

export const UNLOCKS = [
  { id: 'incident', level: 2, name: '緊急対応(攻撃を受ける)' },
  { id: 'ranked', level: 3, name: 'ランク戦' },
  { id: 'encrypt', level: 3, name: '暗号化して脅す' },
  { id: 'clearlog', level: 4, name: 'ログを消す' },
  { id: 'tool3', level: 5, name: '攻撃ツールのLv3' },
] as const;
export type UnlockId = (typeof UNLOCKS)[number]['id'];
export const unlockLevel = (id: UnlockId) => UNLOCKS.find((u) => u.id === id)!.level;
export const unlocked = (p: Player, id: UnlockId) => levelOf(p.xp) >= unlockLevel(id);

export const ACHIEVEMENTS: { name: string; text: string; goal: number; value: (p: Player) => number }[] = [
  { name: '初侵入', text: '侵入を1回成功させる', goal: 1, value: (p) => p.stats.wins },
  { name: '常習犯', text: '侵入を20回成功させる', goal: 20, value: (p) => p.stats.wins },
  { name: '完全犯罪', text: '星3を5回取る', goal: 5, value: (p) => p.stats.perfect },
  { name: '鉄壁', text: '10回守り切る', goal: 10, value: (p) => p.stats.defended },
  { name: '冷静な対応', text: '緊急対応でSを取る', goal: 1, value: (p) => p.stats.incidentS },
  { name: '勝負師', text: 'ランク戦を今季10戦する', goal: 10, value: (p) => p.rankedPlayed },
  { name: 'ベテラン', text: 'レベル8になる', goal: 8, value: (p) => levelOf(p.xp) },
];
