export const TOTAL_CASES = 5;

export const STORAGE_KEYS = {
  meta: 'redthread-meta',
  /** 保存形式を変えたら番号を上げる */
  run: 'redthread-run-v2',
  tutorialSeen: 'redthread-tutorial',
} as const;

export const CREDIBILITY = { campaign: 3, daily: 2 } as const;

export const SCORE = {
  contradiction: 150,
  fatal: 300,
  accompliceBonus: 50,
  solveBase: 400,
  perCase: 150,
  perTurnLeft: 50,
  perfect: 250,
  showdownHit: 200,
  mastermind: 1500,
  reputationMultiplier: 1.25,
} as const;

/** 矛盾を暴いたボーナスで残りターンが上限を超えられる幅 */
export const TURN_OVERFLOW = 5;

export const DRAG_THRESHOLD_PX = 8;

export const PLAY_URL = import.meta.env.VITE_PLAY_URL || 'https://hiroaki3706-art.github.io/red-thread/';

/** https 以外は使わない */
const supportUrl = import.meta.env.VITE_SUPPORT_URL ?? '';
export const SUPPORT_URL = supportUrl.startsWith('https://') ? supportUrl : '';

export const SEED_PARAM = 'seed';
