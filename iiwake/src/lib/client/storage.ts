import type { GameState, Rank, ResultSummary } from '@/lib/game/types';

export interface SaveData {
  version: 1;
  game: GameState;
  draft: string;
  result: ResultSummary | null;
}

const saveKey = (stageId: string) => `iiwake:save:${stageId}`;
const BEST_KEY = 'iiwake:best';
const RANK_ORDER: Rank[] = ['S', 'A', 'B', 'C', 'D'];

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

export function loadSave(stageId: string): SaveData | null {
  const data = read<SaveData>(saveKey(stageId));
  return data?.version === 1 && data.game?.stageId === stageId ? data : null;
}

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
  if (current && RANK_ORDER.indexOf(current) <= RANK_ORDER.indexOf(rank)) return;
  write(BEST_KEY, { ...best, [stageId]: rank });
}
