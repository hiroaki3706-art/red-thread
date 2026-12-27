// 考えている間もウイルスが勝手に動く部分。時間を受け取って「起きること」を返し、適用は別にする。
import type { Stage, State, VFile, VProc } from '../types';

export type Behavior = 'ransom' | 'worm' | 'miner' | 'spy' | 'popup';
export const LIVE_NAMES = ['encrypt', 'spread', 'popup'] as const;
export type LiveName = (typeof LIVE_NAMES)[number];
export interface LiveEvent { name: LiveName; id: string }
export type Timers = Record<string, number>;

/** 何秒ごとに動くか。miner と spy は表示だけで、出来事は起こさない */
const EVERY: Partial<Record<Behavior, [LiveName, number]>> = {
  ransom: ['encrypt', 30], worm: ['spread', 35], popup: ['popup', 25],
};
export const MAX_COPIES = 2;
const COPY_FOLDERS = ['C:\\Users\\Public', 'C:\\ProgramData'];

export const documents = (stage: Stage): VFile[] => stage.files.filter((f) => f.kind === 'data' && f.id.startsWith('doc'));

/** 一時停止中のプロセスは動かない */
export function advance(stage: Stage, state: State, timers: Timers, seconds: number): { timers: Timers; events: LiveEvent[] } {
  const next = { ...timers };
  const events: LiveEvent[] = [];
  stage.procs.forEach((p) => {
    const rule = p.behavior && EVERY[p.behavior];
    if (!rule || state.procs[p.id] !== 'running') return;
    const [name, every] = rule;
    next[p.id] = (next[p.id] ?? 0) + seconds;
    if (next[p.id] < every) return;
    next[p.id] -= every;
    events.push({ name, id: p.id });
  });
  return { timers: next, events };
}

export interface LiveResult {
  stage: Stage;
  state: State;
  message: string;
  destroyed: boolean;
}

export function applyEvent(stage: Stage, state: State, event: LiveEvent): LiveResult {
  const same: LiveResult = { stage, state, message: '', destroyed: false };
  const proc = stage.procs.find((p) => p.id === event.id);
  if (!proc || state.procs[proc.id] !== 'running') return same;
  if (event.name === 'encrypt') return encrypt(stage, state);
  if (event.name === 'spread') return spread(stage, state, proc);
  return same;
}

function encrypt(stage: Stage, state: State): LiveResult {
  const docs = documents(stage);
  if (state.encrypted >= docs.length) return { stage, state, message: '', destroyed: false };
  const doc = docs[state.encrypted];
  const next = { ...state, encrypted: state.encrypted + 1, log: [...state.log, `${doc.name} が暗号化されました`] };
  const destroyed = next.encrypted >= docs.length;
  const message = destroyed
    ? '書類がすべて暗号化されました。「復号したければ、支払ってください」'
    : `🔒 ${doc.name} が暗号化されました（残り${docs.length - next.encrypted}個）。ディスクを使っているものを止めてください。`;
  return { stage, state: next, message, destroyed };
}

/** 別の場所に自分の写しを作って起動する */
function spread(stage: Stage, state: State, proc: VProc): LiveResult {
  const origin = stage.files.find((f) => f.id === proc.fileId) as VFile;
  const copies = stage.files.filter((f) => f.id.startsWith(`${origin.id}-copy`)).length;
  if (copies >= MAX_COPIES) return { stage, state, message: '', destroyed: false };
  const fileId = `${origin.id}-copy${copies}`;
  const procId = `${proc.id}-copy${copies}`;
  const taken = new Set(stage.procs.map((p) => p.pid));
  let pid = proc.pid + 101;
  while (taken.has(pid)) pid++;
  const file: VFile = { ...origin, id: fileId, folder: COPY_FOLDERS[copies] };
  return {
    stage: { ...stage, files: [...stage.files, file], procs: [...stage.procs, { id: procId, fileId, pid }] },
    state: {
      ...state,
      procs: { ...state.procs, [procId]: 'running' },
      log: [...state.log, `PID ${proc.pid} が ${file.folder}\\${file.name} を作成し、起動しました`],
    },
    message: '🐛 ウイルスが自分の写しを作りました。増やしている元を止めてください。',
    destroyed: false,
  };
}
