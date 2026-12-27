// 画面と音の設定。この端末だけに保存する。
export interface Settings {
  volume: 'off' | 'low' | 'mid' | 'high';
  speed: 'slow' | 'normal' | 'instant';
  tempo: 'slow' | 'normal' | 'fast';
  text: 'small' | 'normal' | 'large';
  accent: 'green' | 'blue' | 'amber';
  scanlines: 'on' | 'off';
  motion: 'on' | 'off';
  confirm: 'on' | 'off';
  hints: 'on' | 'off';
}

export const DEFAULTS: Settings = { volume: 'mid', speed: 'normal', tempo: 'normal', text: 'normal', accent: 'green', scanlines: 'on', motion: 'on', confirm: 'on', hints: 'on' };

export const CHOICES: { [K in keyof Settings]: { label: string; options: [Settings[K], string][] } } = {
  volume: { label: '効果音の音量', options: [['off', 'なし'], ['low', '小'], ['mid', '中'], ['high', '大']] },
  speed: { label: '端末の表示速度', options: [['slow', 'ゆっくり'], ['normal', 'ふつう'], ['instant', '一瞬']] },
  tempo: { label: '緊急対応の速さ', options: [['slow', 'ゆっくり'], ['normal', 'ふつう'], ['fast', '速い']] },
  text: { label: '文字の大きさ', options: [['small', '小'], ['normal', '中'], ['large', '大']] },
  accent: { label: '画面の色', options: [['green', '緑'], ['blue', '青'], ['amber', '橙']] },
  scanlines: { label: '走査線(モニター風の縞)', options: [['on', 'あり'], ['off', 'なし']] },
  motion: { label: '動きの演出', options: [['on', 'あり'], ['off', '控えめ']] },
  confirm: { label: '切断の前に確認', options: [['on', 'する'], ['off', 'しない']] },
  hints: { label: '次の一手のヒント', options: [['on', '表示'], ['off', '非表示']] },
};

const KEY = 'ops-settings';

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
    const result: Record<string, string> = { ...DEFAULTS };
    for (const [k, choice] of Object.entries(CHOICES)) {
      if (choice.options.some(([value]) => value === saved[k])) result[k] = saved[k];
    }
    return result as unknown as Settings;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (error) {
    console.warn('Could not save settings', error);
  }
}

export function applySettings(s: Settings): void {
  Object.assign(document.documentElement.dataset, { text: s.text, accent: s.accent, scanlines: s.scanlines, motion: s.motion });
}
