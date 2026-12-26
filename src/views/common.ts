import { SUPPORT_URL } from '../constants';
import { suspectSvg } from '../data';
import { t } from '../i18n';
import type { Suspect } from '../types';

export function suspectBadge(s: Suspect): { text: string; cls: string } {
  if (s.brokenCount >= 2) return { text: t('完全論破', 'Broken'), cls: 'fatal' };
  if (s.isAccomplice && s.brokenCount >= 1) return { text: t('共犯者', 'Accomplice'), cls: 'accomplice' };
  if (s.brokenCount === 1) return { text: t('矛盾あり', 'Lied'), cls: 'liar' };
  if (s.cleared) return { text: t('白（無実を確認）', 'Cleared'), cls: 'cleared' };
  return { text: t('容疑者', 'Suspect'), cls: 'neutral' };
}

export function portrait(s: Suspect, large = false): string {
  return `<div class="polaroid ${large ? 'lg' : ''}">${suspectSvg(s.color, s.styleIdx)}</div>`;
}

export function supportHtml(): string {
  if (!SUPPORT_URL) return '';
  return `<p class="support">${t('楽しめたら、次の事件づくりを応援してください。', 'Enjoyed it? Help make more cases.')}
    <a href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">☕ ${t('開発を支援する', 'Support the game')}</a></p>`;
}
