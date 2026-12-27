/** system/app は消すと壊れる。data は大事な書類。malware だけが駆除対象 */
export type FileKind = 'system' | 'app' | 'data' | 'malware';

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
  reboots: number;
}

export interface Result {
  state: State;
  message: string;
  outcome: 'ok' | 'refused' | 'destroyed' | 'cleared' | 'revived';
}
