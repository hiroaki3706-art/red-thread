import type { Grade } from './session';

const KEY = 'ghost-process-save';

export interface Save {
  /** 次に遊ぶ章 */
  next: number;
  grades: Record<number, Grade>;
}

const empty = (): Save => ({ next: 0, grades: {} });

export function loadSave(): Save {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (value && typeof value === 'object' && 'next' in value && typeof value.next === 'number' && 'grades' in value) {
      return value as Save;
    }
  } catch (error) {
    console.warn('セーブを読めなかったので、最初から始めます', error);
  }
  return empty();
}

export function writeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (error) {
    console.warn('進み具合を保存できませんでした', error);
  }
}

const ORDER: Grade[] = ['C', 'B', 'A', 'S'];
export const best = (a: Grade | undefined, b: Grade): Grade => (a && ORDER.indexOf(a) > ORDER.indexOf(b) ? a : b);
