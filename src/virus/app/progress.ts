// 遊んだ記録の読み書き。
import { HARD_STAGES, STAGES } from '../stages';
import { type Reached } from '../views';

export const SAVE_KEYS: Record<keyof Reached, string> = { easy: 'virus-progress', hard: 'virus-progress-hard' };
/** 最後の章まで解いたか。到達した章の番号だけでは分からないので別に持つ */
export const DONE_KEYS: Record<keyof Reached, string> = { easy: 'virus-done', hard: 'virus-done-hard' };
/** 3章だった試作版の記録。遊んだ人は第4章まで選べるようにする */
const OLD_SAVE_KEY = 'virus-stage';
export const COUNTS: Record<keyof Reached, number> = { easy: STAGES.length, hard: HARD_STAGES.length };

const SEED_RANGE = 1_000_000_000;

export function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function write(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    console.warn('Could not save progress', error);
  }
}

const clampTo = (raw: string | null, count: number): number => Math.min(count - 1, Math.max(0, Number(raw) || 0));
export const randomSeed = () => Math.floor(Math.random() * SEED_RANGE);

function savedReached(): Reached {
  const easy = read(SAVE_KEYS.easy) ?? (read(OLD_SAVE_KEY) === '2' ? '3' : '0');
  return { easy: clampTo(easy, COUNTS.easy), hard: clampTo(read(SAVE_KEYS.hard), COUNTS.hard) };
}

export const reached = savedReached();
