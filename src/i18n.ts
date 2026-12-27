import type { Text } from './types';

const LANG_KEY = 'nightshift-lang';
export type Lang = 'ja' | 'en';

const saved = localStorage.getItem(LANG_KEY);
let lang: Lang = saved === 'ja' || saved === 'en' ? saved : navigator.language.startsWith('ja') ? 'ja' : 'en';
apply();

function apply(): void {
  document.documentElement.lang = lang;
  document.title = lang === 'ja' ? 'NIGHT SHIFT OS — 深夜の怪異駆除デスクトップ' : 'NIGHT SHIFT OS — Haunted Desktop Exorcism';
}

export const getLang = (): Lang => lang;
export const tr = (text: Text): string => text[lang === 'ja' ? 0 : 1];
export const t = (ja: string, en: string): string => (lang === 'ja' ? ja : en);

export function toggleLang(): void {
  lang = lang === 'ja' ? 'en' : 'ja';
  localStorage.setItem(LANG_KEY, lang);
  apply();
}
