import './style.css';
import { LANG, t } from './i18n';
import { parseChallenge } from './share';
import { state } from './state';
import { onStorageError } from './storage';
import { bindActions } from './ui/actions';
import { bindDrag } from './ui/drag';
import { bindKeyboard } from './ui/keyboard';
import { showToast } from './ui/toast';
import { render } from './views/render';
import { drawThreads } from './views/threads';

document.documentElement.lang = LANG;
document.title = t('RED THREAD — 矛盾を繋ぐ捜査ボード', 'RED THREAD — Detective Corkboard Puzzle');

const app = document.getElementById('app') as HTMLElement;

const challenge = parseChallenge(location.search);
if (challenge !== null) {
  state.challengeSeed = challenge;
  state.seedInput = String(challenge);
}

onStorageError((message) => showToast(message, 'bad'));
bindActions(app);
bindDrag(app);
bindKeyboard();
window.addEventListener('resize', () => {
  if (state.screen === 'board' && state.run) drawThreads(state.run.currentCase, state.selectedCardId);
});
render();
