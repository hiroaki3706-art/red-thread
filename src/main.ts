import './style.css';
import { state } from './state';
import { onStorageError } from './storage';
import { bindActions } from './ui/actions';
import { bindDrag } from './ui/drag';
import { bindKeyboard } from './ui/keyboard';
import { showToast } from './ui/toast';
import { render } from './views/render';
import { drawThreads } from './views/threads';

const app = document.getElementById('app') as HTMLElement;

onStorageError((message) => showToast(message, 'bad'));
bindActions(app);
bindDrag(app);
bindKeyboard();
window.addEventListener('resize', () => {
  if (state.screen === 'board' && state.run) drawThreads(state.run.currentCase, state.selectedCardId);
});
render();
