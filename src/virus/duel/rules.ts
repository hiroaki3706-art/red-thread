// 対決の決まり：制限時間と、仕掛けた側の遠隔操作。
import { applyEvent, documents, type LiveResult } from '../live/behaviors';
import type { Stage, State } from '../types';

export const BUDGET = 14;
export const TIME_LIMIT = 300;
export const REMOTE_USES = 3;
export const REMOTE_COOLDOWN = 20;
/** 通信を切っている間は仕事が止まるので、時間が速く減る */
export const OFFLINE_DRAIN = 2;

export const REMOTE_OPS = {
  revive: '止めたプロセスを再起動',
  popup: '偽の警告を出す',
  encrypt: '書類を1つ暗号化',
} as const;
export type RemoteOp = keyof typeof REMOTE_OPS;
export const isRemoteOp = (v: unknown): v is RemoteOp => typeof v === 'string' && Object.prototype.hasOwnProperty.call(REMOTE_OPS, v);

/** 仕掛けた側が起こせるプロセス（止められたが、ファイルが残っているもの） */
export const revivable = (stage: Stage, state: State) => stage.procs.filter((p) => state.procs[p.id] === 'stopped'
  && !state.deleted.includes(p.fileId) && stage.files.find((f) => f.id === p.fileId)?.kind === 'malware');

/** 遠隔操作には、通信と、生きている仕掛けが必要。使えない理由を返す */
export function remoteBlocked(stage: Stage, state: State): string {
  if (!state.online) return '相手が通信を切ったので、遠隔操作は届きません。';
  const malware = (fileId: string) => !state.deleted.includes(fileId) && stage.files.find((f) => f.id === fileId)?.kind === 'malware';
  const running = stage.procs.some((p) => state.procs[p.id] === 'running' && malware(p.fileId));
  // 自動起動の登録が残っていれば、そこが裏口になる
  const backdoor = stage.startups.some((s) => !state.disabled.includes(s.id) && malware(s.fileId));
  return running || backdoor ? '' : '足がかりがなくなったので、遠隔操作できません。';
}

export function applyRemote(stage: Stage, state: State, op: RemoteOp): LiveResult {
  const same: LiveResult = { stage, state, message: '', destroyed: false };
  if (remoteBlocked(stage, state)) return same;
  if (op === 'popup') return { ...same, message: '⚠️ 画面に警告が出ました。' };
  if (op === 'revive') {
    const target = revivable(stage, state)[0];
    if (!target) return same;
    return {
      ...same, message: '📡 外からの命令で、止めたはずのプロセスが起動しました！',
      state: { ...state, procs: { ...state.procs, [target.id]: 'running' }, log: [...state.log, `外部からの接続が PID ${target.pid} を起動しました`] },
    };
  }
  const alive = stage.procs.find((p) => state.procs[p.id] === 'running' && stage.files.find((f) => f.id === p.fileId)?.kind === 'malware');
  if (!alive || state.encrypted >= documents(stage).length) return same;
  return applyEvent(stage, state, { name: 'encrypt', id: alive.id });
}

export const timeLeft = (limit: number, used: number): number => Math.max(0, limit - used);
