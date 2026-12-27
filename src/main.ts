import './style.css';
import { showTitle } from './controller';
import { bindInput } from './input';

bindInput(document.getElementById('app') as HTMLElement);
showTitle();
