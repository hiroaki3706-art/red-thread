import { STORAGE_KEYS } from './constants';
import { LANG, t } from './i18n';
import type { MetaStats, RunState } from './types';

const emptyMeta = (): MetaStats => ({
  runs: 0,
  wins: 0,
  bestScore: 0,
  totalSolved: 0,
  achievements: [],
  dailyClearedDates: [],
});

const RUN_KEY = LANG === 'ja' ? STORAGE_KEYS.run : `${STORAGE_KEYS.run}-${LANG}`;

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
      t('進行状況を保存できませんでした。ブラウザの保存容量がいっぱいか、保存が禁止されています。プライベートモードを解除するか、不要なサイトデータを削除してください。', 'Could not save: browser storage is full or blocked. Leave private mode or clear unused site data.'),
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
  const data = parse(read(RUN_KEY)) as RunState | null;
  return data?.currentCase?.cards && data.phase ? data : null;
}

export function saveRun(run: RunState): void {
  write(RUN_KEY, JSON.stringify(run));
}

export function clearRun(): void {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    reportError(t('セーブを削除できませんでした。ブラウザのサイトデータ設定を確認してください。', 'Could not delete the save. Check your browser\'s site data settings.'));
  }
}

export function isTutorialSeen(): boolean {
  return read(STORAGE_KEYS.tutorialSeen) === '1';
}

export function markTutorialSeen(): void {
  write(STORAGE_KEYS.tutorialSeen, '1');
}
