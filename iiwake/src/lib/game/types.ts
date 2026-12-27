export const EMOTIONS = ['angry', 'suspicious', 'neutral', 'relieved', 'exploded'] as const;
export type Emotion = (typeof EMOTIONS)[number];

export type CardKind = 'normal' | 'bold';

export interface Card {
  readonly id: string;
  readonly kind: CardKind;
  readonly label: string;
  readonly hint: string;
}

export interface FixedFact {
  readonly text: string;
  /** モック判定で、この証拠を否定した言い訳を見つけるためのパターン */
  readonly denial: RegExp;
  readonly rebuttal: string;
}

/** 途中で突きつけられる新証拠 */
export interface Twist {
  /** このターンを終えた直後に出る */
  readonly afterTurn: number;
  readonly line: string;
  readonly fact: FixedFact;
}

export interface Weakness {
  readonly hint: string;
  readonly answer: string;
  /** モック判定用 */
  readonly pattern: RegExp;
}

export interface Stage {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly difficulty: 1 | 2 | 3;
  readonly situation: string;
  readonly opponent: { readonly name: string; readonly persona: string; readonly look: 'manager' | 'director' | 'partner' };
  readonly opening: string;
  readonly facts: readonly FixedFact[];
  readonly twist: Twist;
  readonly weakness: Weakness;
  readonly initialAnger: number;
  readonly clearAnger: number;
  readonly maxTurns: number;
}

/** AI（またはモック）が1ターンごとに返す判定 */
export interface Judgement {
  angerDelta: number;
  credibilityDelta: number;
  hasContradiction: boolean;
  contradictionReason: string;
  newLieTag: string;
  judgeComment: string;
  reply: string;
  emotion: Emotion;
  /** 相手の弱点を突いた。効くのは1回だけ */
  hitWeakness: boolean;
}

export interface TurnRecord {
  text: string;
  cardIds: string[];
  judgement: Judgement;
  /** サーバーが付ける署名。判定やそれまでの会話が書き換えられていないかを確かめる */
  seal: string;
}

export type Outcome = 'cleared' | 'timeout' | 'enraged' | 'exposed';

export interface GameState {
  stageId: string;
  hand: string[];
  history: TurnRecord[];
  anger: number;
  credibility: number;
  outcome: Outcome | null;
}

/** 1ターンの判定としてサーバーが返すもの */
export type SealedJudgement = Pick<TurnRecord, 'judgement' | 'seal'>;

/** 良い順 */
export const RANKS = ['S', 'A', 'B', 'C', 'D'] as const;
export type Rank = (typeof RANKS)[number];

export interface ResultSummary {
  rank: Rank;
  nickname: string;
  comment: string;
  worstLie: string;
  shareText: string;
}

export type JudgeMode = 'mock' | 'ai';
