// 自作問題の下書き。
import { isCustom, newCustom, type Custom } from '../maker/custom';
import { randomSeed } from './progress';
import { ctx } from './state';

const DRAFT_KEY = 'virus-draft';

function loadDraft(): Custom {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (isCustom(value)) return value;
  } catch {
    // 壊れた下書きは作り直す
  }
  return newCustom(randomSeed());
}

ctx.draft = loadDraft();

export function saveDraft(): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(ctx.draft));
  } catch (error) {
    console.warn('Could not save the draft', error);
  }
}

/** data-edit の場所（例 items.0.name）に値を書く */
export function editDraft(path: string, value: string | number | boolean): void {
  const keys = path.split('.');
  const last = keys.pop() as string;
  let target = ctx.draft as unknown as Record<string, unknown>;
  for (const key of keys) target = target[key] as Record<string, unknown>;
  target[last] = typeof target[last] === 'number' ? Number(value) : value;
  saveDraft();
}

export function removeFromDraft(path: string): void {
  const [key, raw] = path.split('.');
  const index = Number(raw);
  if (key === 'items') {
    // 番号で指している相手がずれないように直す
    const shift = (n: number) => (n === index ? -1 : n > index ? n - 1 : n);
    ctx.draft.items = ctx.draft.items.filter((_, i) => i !== index).map((x) => ({ ...x, partner: shift(x.partner), restores: shift(x.restores) }));
  } else if (key === 'apps') ctx.draft.apps.splice(index, 1);
  else ctx.draft.notes.splice(index, 1);
  saveDraft();
}
