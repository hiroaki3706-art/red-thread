import './style.css';
import { showTitle } from './controller';
import { bindInput } from './input';
import { track } from './metrics';

bindInput(document.getElementById('app') as HTMLElement);
showTitle();
track('night-shift', 'visit');
