export type Lang = 'ja' | 'en';

const LANG_KEY = 'redthread-lang';

const isLang = (v: unknown): v is Lang => v === 'ja' || v === 'en';

/** URL指定 → 前回の選択 → ブラウザの言語 の順で決める */
function detect(): Lang {
  if (typeof window === 'undefined') return 'ja';
  const fromUrl = new URLSearchParams(location.search).get('lang');
  try {
    if (isLang(fromUrl)) localStorage.setItem(LANG_KEY, fromUrl);
    const saved = fromUrl ?? localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    if (isLang(fromUrl)) return fromUrl;
  }
  return navigator.language.startsWith('ja') ? 'ja' : 'en';
}

/** 読み込み時に一度だけ決める。切り替えは再読み込みで反映する */
export const LANG: Lang = detect();

export const t = (ja: string, en: string): string => (LANG === 'ja' ? ja : en);

export function switchLang(): void {
  const next: Lang = LANG === 'ja' ? 'en' : 'ja';
  const url = new URL(location.href);
  url.searchParams.set('lang', next);
  location.replace(url);
}
