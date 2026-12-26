import { STORAGE_KEYS } from './constants';
import type { MetaStats, RunState } from './types';

const emptyMeta = (): MetaStats => ({
  runs: 0,
  wins: 0,
  bestScore: 0,
  totalSolved: 0,
  achievements: [],
  dailyClearedDates: [],
});

let reportError: (message: string) => void = () => {};

export function onStorageError(handler: (message: string) => void): void {
  reportError = handler;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    reportError(
      '進行状況を保存できませんでした。ブラウザの保存容量がいっぱいか、保存が禁止されています。プライベートモードを解除するか、不要なサイトデータを削除してください。',
    );
  }
}

function parse(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadMeta(): MetaStats {
  return { ...emptyMeta(), ...(parse(read(STORAGE_KEYS.meta)) as Partial<MetaStats> | null) };
}

export function saveMeta(meta: MetaStats): void {
  write(STORAGE_KEYS.meta, JSON.stringify(meta));
}

export function loadRun(): RunState | null {
  const data = parse(read(STORAGE_KEYS.run)) as RunState | null;
  return data?.currentCase?.cards && data.phase ? data : null;
}

export function saveRun(run: RunState): void {
  write(STORAGE_KEYS.run, JSON.stringify(run));
}

export function clearRun(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.run);
  } catch {
    reportError('セーブを削除できませんでした。ブラウザのサイトデータ設定を確認してください。');
  }
}

export function isTutorialSeen(): boolean {
  return read(STORAGE_KEYS.tutorialSeen) === '1';
}

export function markTutorialSeen(): void {
  write(STORAGE_KEYS.tutorialSeen, '1');
}
