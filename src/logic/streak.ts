import { todayDateStr } from '../rng';

/** 本日の特別事件の連続解決日数。今日まだ解いていなければ、昨日までの記録を数える */
export function dailyStreak(clearedDates: readonly string[], today = todayDateStr()): number {
  const cleared = new Set(clearedDates);
  const [y, m, d] = today.split('-').map(Number);
  const dateBefore = (days: number): string => todayDateStr(new Date(y, m - 1, d - days));
  const start = cleared.has(today) ? 0 : 1;
  let streak = 0;
  while (cleared.has(dateBefore(start + streak))) streak++;
  return streak;
}

export const ARCHIVE_DAYS = 7;

/** 昨日から遡る日付の一覧 */
export function pastDates(today = todayDateStr(), days = ARCHIVE_DAYS): string[] {
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: days }, (_, i) => todayDateStr(new Date(y, m - 1, d - i - 1)));
}
