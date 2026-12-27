// 依頼: 日替わり4件と週替わり3件。出来事(event)を数えて、達成したら報酬を受け取る。
export type MissionEvent = 'raid' | 'quiet' | 'ranked' | 'perfect' | 'heist' | 'incident' | 'guard' | 'upgrade' | 'collect';

export interface Mission { id: string; on: MissionEvent; name: string; goal: number; coins: number; xp: number; from: string }

const daily = (on: MissionEvent, name: string, goal: number, coins: number, from: string): Mission => ({ id: on, on, name, goal, coins, xp: 30, from });

export const DAILY_POOL: Mission[] = [
  daily('raid', '侵入テストを2回成功させる', 2, 150, '営業部'),
  daily('quiet', '追跡度50%未満で侵入に成功する', 1, 200, '霧島'),
  daily('ranked', 'ランク戦を2回戦う', 2, 150, '大会事務局'),
  daily('perfect', '星3で侵入に成功する', 1, 250, '霧島'),
  daily('heist', 'データを90%以上持ち出して証明する', 1, 250, '依頼主'),
  daily('incident', '緊急対応を1回最後までやる', 1, 150, '監視室'),
  daily('guard', '緊急対応で評価A以上を取る', 1, 220, '監視室'),
  daily('upgrade', '守りか道具を2回強化する', 2, 120, '情報システム部'),
  daily('collect', '稼働収益を1回受け取る', 1, 80, '経理'),
];
export const DAILY_COUNT = 4;

export const WEEKLY: Mission[] = [
  { id: 'w-raid', on: 'raid', name: '今週、侵入テストを10回成功させる', goal: 10, coins: 700, xp: 150, from: '営業部' },
  { id: 'w-incident', on: 'incident', name: '今週、緊急対応を5回やる', goal: 5, coins: 600, xp: 150, from: '監視室' },
  { id: 'w-quiet', on: 'quiet', name: '今週、静かな侵入を5回成功させる', goal: 5, coins: 800, xp: 180, from: '霧島' },
];

/** 依頼の中身は日付で決まる。どの端末でも同じ日は同じ依頼 */
export function dailyFor(day: string): Mission[] {
  let seed = [...day].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7);
  const pool = [...DAILY_POOL];
  return Array.from({ length: DAILY_COUNT }, () => {
    seed = (seed * 48271) % 2147483647;
    return pool.splice(seed % pool.length, 1)[0];
  });
}

/** 月曜はじまりの週の名前(その週の月曜の日付) */
export function weekOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
