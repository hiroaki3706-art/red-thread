import './ui/style.css';
import { localBackend } from './net/local';
import { remoteBackend } from './net/remote';
import { startApp } from './ui/app';

// サーバーのURLが設定されていれば対人戦、なければCPU戦
const url = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_FORTRESS_API;
startApp(document.querySelector('#app') as HTMLElement, url ? remoteBackend(url, localStorage) : localBackend(localStorage));
