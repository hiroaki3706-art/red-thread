// 対戦の数字の部分：電力、手札、耐久力、CPU。
import { shuffled } from '../../logic/rules';
import type { UpgradeId } from '../base/profile';
import { CARDS, type AttackId, type CardId } from './cards';

export const MATCH_SECONDS = 180;
export const HAND_SIZE = 4;
/** 脅威を1つ駆除すると戻る電力 */
export const CLEAN_BONUS = 2;
export const BLUNDER_DAMAGE = 15;
export const TRAP_DAMAGE = 10;

export interface Fighter {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  secondsPerEnergy: number;
  hand: CardId[];
  queue: CardId[];
  shield: boolean;
}

export function createFighter(levels: Record<UpgradeId, number>, random: () => number): Fighter {
  const deck = shuffled(Object.keys(CARDS) as CardId[], random);
  const maxHp = 100 + levels.wall * 10;
  return {
    hp: maxHp, maxHp, energy: 5, maxEnergy: 8 + levels.power, secondsPerEnergy: 3 - levels.cooling * 0.3,
    hand: deck.slice(0, HAND_SIZE), queue: deck.slice(HAND_SIZE), shield: false,
  };
}

/** 1秒あたりに削られる耐久力。重いカードほど痛い */
export const drainOf = (card: AttackId): number => (0.15 + CARDS[card].cost * 0.06) * (card === 'ransom' ? 2 : 1);

export function tickFighter(f: Fighter, threats: AttackId[], seconds: number): Fighter {
  const drain = threats.reduce((sum, card) => sum + drainOf(card), 0);
  return {
    ...f,
    hp: Math.max(0, f.hp - drain * seconds),
    energy: Math.min(f.maxEnergy, f.energy + seconds / f.secondsPerEnergy),
  };
}

export const damage = (f: Fighter, amount: number): Fighter => ({ ...f, hp: Math.max(0, f.hp - amount) });
export const charge = (f: Fighter, amount: number): Fighter => ({ ...f, energy: Math.min(f.maxEnergy, f.energy + amount) });

/** 手札を使う。使ったカードは山の一番下に回る。電力が足りなければ null */
export function playCard(f: Fighter, index: number): { fighter: Fighter; card: CardId } | null {
  const card = f.hand[index];
  if (!card || f.energy < CARDS[card].cost) return null;
  const [drawn, ...rest] = f.queue;
  const hand = f.hand.map((c, i) => (i === index ? drawn : c));
  return {
    card,
    fighter: { ...f, hand, queue: [...rest, card], energy: f.energy - CARDS[card].cost, shield: f.shield || card === 'shield' },
  };
}

/** CPU は時間ごとにカードを送り、届いた脅威を重さに応じた時間で片付ける */
export interface Cpu {
  hp: number;
  maxHp: number;
  nextAttack: number;
  threats: { card: AttackId; left: number }[];
}

export const cpuLevel = (trophies: number): number => Math.min(5, 1 + Math.floor(trophies / 90));
export const cpuInterval = (level: number): number => 24 - level * 3;
export const createCpu = (): Cpu => ({ hp: 100, maxHp: 100, nextAttack: 15, threats: [] });
export const cpuReceive = (cpu: Cpu, card: AttackId, level: number): Cpu =>
  ({ ...cpu, threats: [...cpu.threats, { card, left: CARDS[card].cost * (11 - level) }] });

export function tickCpu(cpu: Cpu, level: number, seconds: number, random: () => number): { cpu: Cpu; attack: AttackId | null } {
  const drain = cpu.threats.reduce((sum, t) => sum + drainOf(t.card), 0);
  // 1つずつ順に片付ける
  const [first, ...others] = cpu.threats;
  const threats = first ? [{ ...first, left: first.left - seconds }, ...others].filter((t) => t.left > 0) : [];
  let nextAttack = cpu.nextAttack - seconds;
  let attack: AttackId | null = null;
  if (nextAttack <= 0) {
    const pool: AttackId[] = level < 3 ? ['lone', 'lone', 'pair', 'popup', 'worm'] : ['lone', 'pair', 'worm', 'family', 'cloaked', 'ransom'];
    attack = pool[Math.floor(random() * pool.length)];
    nextAttack = cpuInterval(level);
  }
  return { cpu: { ...cpu, hp: Math.max(0, cpu.hp - drain * seconds), nextAttack, threats }, attack };
}

export type Outcome = 'win' | 'lose' | 'draw';

/** 耐久力が尽きるか時間切れなら結果を返す。割合で比べる */
export function judge(mine: { hp: number; maxHp: number }, theirs: { hp: number; maxHp: number }, elapsed: number): Outcome | null {
  if (mine.hp > 0 && theirs.hp > 0 && elapsed < MATCH_SECONDS) return null;
  const diff = mine.hp / mine.maxHp - theirs.hp / theirs.maxHp;
  return Math.abs(diff) < 0.005 ? 'draw' : diff > 0 ? 'win' : 'lose';
}
