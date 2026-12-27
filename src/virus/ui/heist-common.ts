// 攻防戦の画面で共通して使う型と部品。
import type { Heist, Side, TaskName } from '../heist/engine';
import { esc } from './html';

export interface HeistView {
  state: Heist;
  side: Side;
  cpu: boolean;
  host: boolean;
  /** 自分の直前の操作が通らなかった理由 */
  error: string;
  disguise: number;
  gain: string;
  /** 切断など、続けられない理由 */
  lost: string;
  /** 説明を読み終えたか。両方がそろうまで時間は進まない */
  ready: boolean;
  rivalReady: boolean;
  /** 相手のランクポイント */
  rivalPoints: number;
  /** 練習の何段階目か。対戦では null */
  lesson: number | null;
}

export const TASK_NAMES: Record<TaskName, string> = {
  brute: 'ログインを試行', scan: '偵察', persist: '自動起動に登録', rotate: 'IPを変更', escalate: '権限昇格', account: 'アカウント作成',
  wipe: 'ログを消去', keylog: '入力を記録', pack: '圧縮', peek: '中身を確認', password: 'パスワードを変更', encrypt: '暗号化',
  antivirus: 'ウイルススキャン', inspect: '調査', decoy: '囮を作成',
};

export const win = (title: string, body: string, cls = '') =>
  `<div class="window ${cls}" data-win="${title}"><div class="titlebar"><span>${title}</span><span aria-hidden="true">— ▢ ✕</span></div><div class="window-body" data-scroll="${title}">${body}</div></div>`;

export const rows = (items: string[], empty: string) => (items.length ? `<ul class="list">${items.join('')}</ul>` : `<p class="empty">${empty}</p>`);

/** 調べて分かったこと */
export const facts = (pairs: [string, string][]) => `<dl class="facts">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
