import { ADVANCED_STAGES } from './stages/advanced';
import { BASIC_STAGES } from './stages/basic';
import { HARD_STAGES } from './stages/hard';
import type { Stage } from './types';

export const STAGES: Stage[] = [...BASIC_STAGES, ...ADVANCED_STAGES];
export { HARD_STAGES };
/** 画面の章番号はこの並び。前半がやさしい、後半がむずかしい */
export const ALL_STAGES: Stage[] = [...STAGES, ...HARD_STAGES];

export const GLOSSARY: [string, string][] = [
  ['プロセス', '今動いているプログラム。止めてもファイルは残る。'],
  ['PID', 'プロセスの背番号。イベントログではこの番号で呼ばれることがある。'],
  ['一時停止', '終了させずに眠らせる。眠っている間は何もできない。'],
  ['自動起動', '再起動した時に、勝手に動き出すものの登録。「スタートアップ」と「タスクスケジューラ」がある。'],
  ['署名', '作った会社の名札。ないものは怪しい。'],
  ['ハッシュ', 'ファイルの中身の指紋。中身が違えば値も違う。'],
  ['隠しファイル', '普段は一覧に出ないファイル。ファイル画面のチェックで表示できる。'],
  ['System32 / AppData / Temp', 'System32 は Windows の部品置き場。AppData はアプリの個人用置き場で、Temp はその一時置き場。'],
  ['ネットワーク', '端末の外との通信。切ると、外からの取り寄せはできなくなる。'],
  ['ダウンロードジョブ', '外からファイルを取り寄せる予約。通信中は変更できない。'],
];
