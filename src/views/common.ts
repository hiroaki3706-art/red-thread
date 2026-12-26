import { suspectSvg } from '../data';
import type { Suspect } from '../types';

export function suspectBadge(s: Suspect): { text: string; cls: string } {
  if (s.brokenCount >= 2) return { text: '完全論破', cls: 'fatal' };
  if (s.isAccomplice && s.brokenCount >= 1) return { text: '共犯者', cls: 'accomplice' };
  if (s.brokenCount === 1) return { text: '矛盾あり', cls: 'liar' };
  if (s.cleared) return { text: '白（無実を確認）', cls: 'cleared' };
  return { text: '容疑者', cls: 'neutral' };
}

export function portrait(s: Suspect, large = false): string {
  return `<div class="polaroid ${large ? 'lg' : ''}">${suspectSvg(s.color, s.styleIdx)}</div>`;
}
