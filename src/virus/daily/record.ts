// 本日の感染の記録（連続日数・その日の成績）。
import { dateKey, dateSeed } from '../../logic/rules';

const KEY = 'virus-daily';
/** この日を第1回とする */
const FIRST_DAY = new Date(2026, 11, 27);
const DAY_MS = 86_400_000;

export interface DailyRecord {
  date: string;
  /** その日の失敗（やり直し）回数 */
  fails: number;
  cleared: boolean;
  lastCleared: string;
  streak: number;
}

export const today = (): { key: string; seed: number; number: number } => {
  const now = new Date();
  const key = dateKey(now);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return { key, seed: dateSeed(key), number: Math.round((midnight.getTime() - FIRST_DAY.getTime()) / DAY_MS) + 1 };
};

const previousDay = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d - 1));
};

/** 日付が変わっていたら当日分を空にし、途切れた連続日数は0にする */
export function rollOver(record: Partial<DailyRecord>, key: string): DailyRecord {
  const lastCleared = record.lastCleared ?? '';
  const alive = lastCleared === key || lastCleared === previousDay(key);
  const same = record.date === key;
  return {
    date: key,
    fails: same ? record.fails ?? 0 : 0,
    cleared: same && (record.cleared ?? false),
    lastCleared,
    streak: alive ? record.streak ?? 0 : 0,
  };
}

export function markCleared(record: DailyRecord): DailyRecord {
  if (record.cleared) return record;
  return { ...record, cleared: true, lastCleared: record.date, streak: record.streak + 1 };
}

export function loadDaily(key: string): DailyRecord {
  try {
    return rollOver(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<DailyRecord>, key);
  } catch {
    return rollOver({}, key);
  }
}

export function saveDaily(record: DailyRecord): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(record));
  } catch (error) {
    console.warn('Could not save the daily record', error);
  }
}
