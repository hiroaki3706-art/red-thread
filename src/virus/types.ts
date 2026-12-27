/** system/app は消すと壊れる。data は大事な書類。malware は削除、infected（書き換えられた本物）は修復する */
export type FileKind = 'system' | 'app' | 'data' | 'malware' | 'infected';

export interface VFile {
  id: string;
  folder: string;
  name: string;
  kind: FileKind;
  signer: string;
  created: string;
  size: string;
  hash: string;
  hidden?: boolean;
  /** 削除に必要な暗証番号 */
  lock?: string;
  /** 操作するたびに名前が順に変わる */
  aliases?: string[];
  content?: string;
}

export interface VProc {
  id: string;
  fileId: string;
  pid: number;
  /** この相手が終了すると、すぐ起動し直す（自分が動いている間だけ） */
  guards?: string[];
  /** この相手が残っているうちに終了させると、被害が出る */
  deadman?: string[];
  /** 動いている間、修復したファイルを書き換え直す */
  infects?: string[];
  /** タスクマネージャーに表示されない。PID を指定して操作する */
  cloaked?: boolean;
  /** 時間がたつと勝手にすること */
  behavior?: import('./live/behaviors').Behavior;
}

export interface VStartup {
  id: string;
  name: string;
  source: 'スタートアップ' | 'タスクスケジューラ' | 'ダウンロードジョブ';
  fileId: string;
  /** 再起動時に作り直すファイル */
  restores?: string[];
  /** 再起動時に有効に戻す自動起動 */
  enables?: string[];
  /** 通信がつながっている間、消しても取り寄せ直すファイル。通信中は設定を変えられない */
  fetches?: string[];
  /** 再起動時に書き換え直すファイル */
  infects?: string[];
}

export interface Stage {
  title: string;
  brief: string;
  /** 章の始めにウイルスが話しかけてくる言葉 */
  greeting: string;
  /** 仕掛けが効いた時の挑発 */
  taunt: string;
  files: VFile[];
  procs: VProc[];
  startups: VStartup[];
  log: string[];
  /** 通信モニタに出る接続。指定した章だけタブが増える */
  connections?: { pid: number; dest: string }[];
  /** 操作できる回数。超えると時間切れ */
  limit?: number;
  hints: string[];
  clear: string;
  /** クリア後の「何が起きていたのか」 */
  explain: string[];
}

export type ProcState = 'running' | 'suspended' | 'stopped';

export interface State {
  procs: Record<string, ProcState>;
  deleted: string[];
  disabled: string[];
  log: string[];
  online: boolean;
  unlocked: string[];
  repaired: string[];
  /** 端末の状態を変えた操作の回数 */
  turns: number;
  reboots: number;
  /** 暗号化された書類の数 */
  encrypted: number;
}

export interface Result {
  state: State;
  message: string;
  outcome: 'ok' | 'refused' | 'destroyed' | 'cleared' | 'revived';
}
