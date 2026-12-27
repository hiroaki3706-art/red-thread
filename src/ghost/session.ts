// 1章ぶんの進行。画面に依存せず、判定は virus/rules をそのまま使う。
import { deleteFile, initialState, kill, reboot, repair, setSuspended, toggleNetwork, toggleStartup, unlock } from '../virus/rules';
import type { Result, Stage, State } from '../virus/types';

export type Action =
  | { type: 'kill' | 'suspend' | 'resume' | 'delete' | 'repair' | 'startup'; id: string }
  | { type: 'unlock'; id: string; code: string }
  | { type: 'network' | 'reboot' };

export interface Session {
  state: State;
  /** 「1手戻す」で戻れる状態 */
  history: State[];
  hints: number;
  /** やり直しや巻き戻しの回数。評価に響く */
  mistakes: number;
  status: 'playing' | 'destroyed' | 'cleared';
}

export const startSession = (stage: Stage): Session =>
  ({ state: initialState(stage), history: [], hints: 0, mistakes: 0, status: 'playing' });

function run(stage: Stage, state: State, action: Action): Result {
  switch (action.type) {
    case 'kill': return kill(stage, state, action.id);
    case 'suspend': return setSuspended(stage, state, action.id, true);
    case 'resume': return setSuspended(stage, state, action.id, false);
    case 'delete': return deleteFile(stage, state, action.id);
    case 'repair': return repair(stage, state, action.id);
    case 'startup': return toggleStartup(stage, state, action.id);
    case 'unlock': return unlock(stage, state, action.id, action.code);
    case 'network': return toggleNetwork(stage, state);
    case 'reboot': return reboot(stage, state);
  }
}

export function act(stage: Stage, session: Session, action: Action): { session: Session; result: Result } {
  const result = run(stage, session.state, action);
  if (result.outcome === 'refused') return { session: { ...session, state: result.state }, result };
  if (result.outcome === 'destroyed') {
    // 壊れた後は、操作前の状態を残しておき「直前に戻る」で続けられるようにする
    return { session: { ...session, status: 'destroyed', mistakes: session.mistakes + 1 }, result };
  }
  const status = result.outcome === 'cleared' ? 'cleared' : 'playing';
  return { session: { ...session, status, state: result.state, history: [...session.history, session.state] }, result };
}

export function undo(session: Session): Session {
  // 壊れた直後は、壊れる前の状態がそのまま残っている
  if (session.status === 'destroyed') return { ...session, status: 'playing' };
  const previous = session.history.at(-1);
  if (!previous) return session;
  return { ...session, state: previous, history: session.history.slice(0, -1), mistakes: session.mistakes + 1 };
}

export type Grade = 'S' | 'A' | 'B' | 'C';

export function grade(hints: number, mistakes: number): Grade {
  const penalty = hints * 2 + mistakes;
  if (penalty === 0) return 'S';
  if (penalty <= 2) return 'A';
  return penalty <= 5 ? 'B' : 'C';
}
