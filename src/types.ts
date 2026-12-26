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
  | 'zero_miss_run';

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
}

export interface ContradictionPair {
  id: string;
  cardA: string;
  cardB: string;
  title: string;
  explanation: string;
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
  perkUsedThisCase: Record<string, boolean>;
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
  currentCase: CaseData | null;
}

export interface MetaStats {
  runs: number;
  wins: number;
  bestScore: number;
  totalSolved: number;
  achievements: AchievementId[];
  dailyClearedDates: string[];
}
