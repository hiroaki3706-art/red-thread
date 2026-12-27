import { saveSchema, type SaveData } from '@/lib/game/schema';
import { RANKS, type Rank } from '@/lib/game/types';

export type { SaveData };

const saveKey = (stageId: string) => `iiwake:save:${stageId}`;
const BEST_KEY = 'iiwake:best';

/** 保存領域が使えない・壊れている場合は、保存なしで遊べるようにする */
function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 容量超過やプライベートモードでは保存を諦める
  }
}

/** 壊れた保存データや古い形式は捨てて、最初から遊べるようにする */
export function loadSave(stageId: string): SaveData | null {
  const parsed = saveSchema.safeParse(read(saveKey(stageId)));
  return parsed.success && parsed.data.game.stageId === stageId ? parsed.data : null;
}

export const clearSave = (stageId: string) => {
  try {
    window.localStorage.removeItem(saveKey(stageId));
  } catch {
    // 保存領域が使えなければ、消すものもない
  }
};

export const writeSave = (stageId: string, data: SaveData) => write(saveKey(stageId), data);

export const readBestRaw = (): string => {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '{}';
  } catch {
    return '{}';
  }
};

export function recordRank(stageId: string, rank: Rank): void {
  const best = read<Record<string, Rank>>(BEST_KEY) ?? {};
  const current = best[stageId];
  if (current && RANKS.indexOf(current) <= RANKS.indexOf(rank)) return;
  write(BEST_KEY, { ...best, [stageId]: rank });
}
