import { sfx } from '../audio';
import { ACHIEVEMENTS } from '../data';
import { t } from '../i18n';
import type { AchievementId } from '../types';

const TOAST_MS = 3200;
const ACTION_TOAST_MS = 7000;
const ACHIEVEMENT_MS = 3800;
const CUT_IN_MS = 900;

export type ToastKind = 'info' | 'good' | 'bad';

export function showToast(
  message: string,
  kind: ToastKind = 'info',
  action?: { label: string; run: () => void },
): void {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.textContent = action.label;
    button.addEventListener('click', () => {
      el.remove();
      action.run();
    });
    el.appendChild(button);
  }
  document.body.appendChild(el);
  setTimeout(() => el.remove(), action ? ACTION_TOAST_MS : TOAST_MS);
}

export function showAchievement(id: AchievementId): void {
  const def = ACHIEVEMENTS[id];
  const stack =
    document.querySelector('.ach-stack') ??
    document.body.appendChild(Object.assign(document.createElement('div'), { className: 'ach-stack' }));
  const el = document.createElement('div');
  el.className = 'ach-toast';
  el.innerHTML = `<span class="ach-ic">${def.icon}</span><div><b>${t('実績解除', 'Unlocked')}: ${def.title}</b><small>${def.desc}</small></div>`;
  stack.appendChild(el);
  sfx.achievement();
  setTimeout(() => el.remove(), ACHIEVEMENT_MS);
}

/** 矛盾を暴いた瞬間の演出。操作は妨げない */
export function showCutIn(text: string): void {
  document.querySelector('.cut-in')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'cut-in', textContent: text });
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  setTimeout(() => el.remove(), CUT_IN_MS);
}
