import type { MetaStats, RunSave } from './types';

const META_KEY = 'nightshift-meta';
const RUN_KEY = 'nightshift-run';
const HINT_KEY = 'nightshift-hint';

const DEFAULT_META: MetaStats = {
  bestNight: 1,
  wins: 0,
  totalShredded: 0,
  bestEndlessSec: 0,
  bestCombo: 0,
  bestScore: 0,
  unlockedLogs: [],
  endings: [],
  daily: null,
  revoltCleared: false,
};

/** 保存が使えない環境（プライベートモードや埋め込み）でも遊べるようにする */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (error) {
    console.warn('Could not save progress', error);
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const loadMeta = (): MetaStats => ({ ...DEFAULT_META, ...parse<Partial<MetaStats>>(read(META_KEY)) });
export const saveMeta = (meta: MetaStats): void => write(META_KEY, JSON.stringify(meta));
export const loadRun = (): RunSave | null => parse<RunSave>(read(RUN_KEY));
export const saveRun = (run: RunSave | null): void => write(RUN_KEY, run && JSON.stringify(run));
export const hintSeen = (): boolean => read(HINT_KEY) === '1';
export const markHintSeen = (): void => write(HINT_KEY, '1');
