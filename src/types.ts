export type CardKind = 'testimony' | 'evidence' | 'confession' | 'forged';

export interface StickyNote {
  id: string;
  text: string;
  x: number;
  y: number;
  rot: number;
}

export type AchievementId =
  | 'first_solve'
  | 'perfect_case'
  | 'catch_forgery'
  | 'expose_accomplice'
  | 'daily_clear'
  | 'full_clear'
  | 'note_taker'
  | 'zero_miss_run'
  | 'mastermind';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  icon: string;
  desc: string;
}

export interface Suspect {
  id: string;
  name: string;
  role: string;
  color: string;
  initials: string;
  styleIdx: number;
  isCulprit: boolean;
  isRedHerring: boolean;
  isAccomplice: boolean;
  cleared: boolean;
  brokenCount: number;
}

export interface EvidenceCard {
  id: string;
  kind: CardKind;
  title: string;
  body: string;
  timestamp?: string;
  suspectIds: string[];
  layer: number;
  unlocked: boolean;
  x: number;
  y: number;
  rot: number;
  isLie: boolean;
  isForged?: boolean;
  solved: boolean;
  /** そのカードが主張する事実。食い違いの判定に使う */
  claims: Claim[];
}

/** 犯行時刻を基準にした事実の主張 */
export type Claim =
  | { type: 'at'; who: string; room: string }
  | { type: 'notAt'; who: string; room: string }
  | { type: 'alone'; who: string; room: string }
  | { type: 'emptyRoom'; room: string }
  | { type: 'did'; who: string; deed: Deed }
  | { type: 'didNot'; who: string; deed: Deed }
  | { type: 'recording'; id: string }
  | { type: 'invalidRecording'; id: string };

export type Deed = 'enterCrimeRoom' | 'useDevice' | 'touchWeapon' | 'callWitness' | 'changeClothes' | 'metVictim' | 'openSafe' | 'prepareWeapon' | 'talkVictim' | 'hurtAtDinner';

export interface ContradictionPair {
  id: string;
  cardA: string;
  cardB: string;
  title: string;
  explanation: string;
  retort?: string;
  targetSuspectId: string;
  unlocksLayer: number;
  clearsSuspectId?: string;
  tag?: 'alibi' | 'forgery' | 'accomplice' | 'redherring' | 'fatal';
  isFatal: boolean;
  solved: boolean;
}

export type PerkId =
  | 'polygraph'
  | 'crosscheck'
  | 'lockdown'
  | 'instinct'
  | 'interrogate'
  | 'autoclear'
  | 'backup'
  | 'reputation';

export interface PerkDef {
  id: PerkId;
  name: string;
  icon: string;
  kind: 'active' | 'passive';
  desc: string;
}

export interface CaseData {
  caseNum: number;
  seed: number;
  settingTitle: string;
  settingDesc: string;
  victimName: string;
  crimeTime: string;
  /** 古い保存データには無い */
  confession?: string;
  crimeRoom: string;
  weapon: string;
  suspects: Suspect[];
  cards: EvidenceCard[];
  contradictions: ContradictionPair[];
  notes: StickyNote[];
  isDaily?: boolean;
  dailyDate?: string;
  maxTurns: number;
  turnsLeft: number;
  wrongLinksThisCase: number;
  perkUsedThisCase: Partial<Record<PerkId, boolean>>;
  highlightedHintCardId: string | null;
}

export interface RunState {
  mode: 'campaign' | 'daily';
  seed: number;
  caseNum: number;
  credibility: number;
  maxCredibility: number;
  score: number;
  perks: PerkId[];
  solvedCases: number;
  perfectCases: number;
  totalWrongLinks: number;
  currentCase: CaseData;
  /** 再開時に戻る画面 */
  phase: RunPhase;
  /** 解決した事件のランクを順に記録（古い保存データには無い） */
  ranks?: Rank[];
  showdown?: ShowdownState;
  /** 自白で得た黒幕の手がかり（特徴の番号） */
  clues?: number[];
  /** 黒幕の告発結果。未告発なら無い */
  mastermindCaught?: boolean;
  lastCleared: ClearedInfo | null;
  draftOptions: PerkId[];
}

export type RunPhase = 'board' | 'showdown' | 'caseClear' | 'perkDraft' | 'mastermind';

export interface ShowdownState {
  round: number;
  misses: number;
}

export type Rank = 'S' | 'A' | 'B' | 'C';

export interface ClearedInfo {
  rank?: Rank;
  /** 決め手を暴けなかった時は空 */
  confession?: string;
  caseNum: number;
  culprit: Suspect;
  scoreGained: number;
  perfect: boolean;
  turnsBonus: number;
}

export interface MetaStats {
  runs: number;
  wins: number;
  bestScore: number;
  totalSolved: number;
  achievements: AchievementId[];
  dailyClearedDates: string[];
}
