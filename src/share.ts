import { game } from './game/state';
import { t } from './i18n';
import type { Ending } from './types';

const PLAY_URL = import.meta.env.VITE_PLAY_URL || 'https://hiroaki3706-art.github.io/red-thread/';

export function shareText(ending: Ending | null): string {
  const head =
    game.mode === 'revolt'
      ? game.ram > 0
        ? t('⚠ 第6夜「OSの反乱」を制圧', '⚠ Survived Night 6: The OS Revolts')
        : t('💀 第6夜「OSの反乱」に敗北', '💀 Lost to Night 6: The OS Revolts')
      : game.mode === 'daily'
      ? t(`📅 本日のシフト ${game.dailyKey}`, `📅 Today's Shift ${game.dailyKey}`)
      : game.mode === 'endless'
        ? t(`♾️ エンドレス ${Math.floor(game.elapsed)}秒生存`, `♾️ Survived ${Math.floor(game.elapsed)}s in Endless`)
        : ending
          ? ending === 'rescue'
            ? t('🌅 真の結末に到達', '🌅 Reached the true ending')
            : t('💽 全5夜を生還', '💽 Survived all 5 nights')
          : t(`💀 第${game.night}夜でブルースクリーン`, `💀 Blue-screened on night ${game.night}`);
  return `NIGHT SHIFT OS 🖥️\n${head}\n${t('スコア', 'Score')} ${game.score.toLocaleString()} / ${t('最大コンボ', 'Max combo')} ${game.maxCombo}\n${PLAY_URL}`;
}

/** 共有メニューがあれば開き、なければコピーする。結果を知らせる文を返す */
export async function share(text: string): Promise<string> {
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return t('共有しました', 'Shared');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return '';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return t('結果をコピーしました。SNSに貼り付けてください', 'Copied. Paste it anywhere to share');
  } catch {
    window.prompt(t('コピーできませんでした。下の文を選んでコピーしてください', 'Could not copy. Select and copy the text below'), text);
    return '';
  }
}
