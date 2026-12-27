// ウイルスの振る舞い。画面に依存せず、状態を受け取って次の状態を返す。
import type { ProcState, Result, Stage, State, VFile } from './types';

export function initialState(stage: Stage): State {
  return {
    procs: Object.fromEntries(stage.procs.map((p): [string, ProcState] => [p.id, 'running'])),
    deleted: [],
    disabled: [],
    log: [...stage.log],
    online: true,
    unlocked: [],
    repaired: [],
    turns: 0,
    reboots: 0,
    encrypted: 0,
  };
}

const copy = (s: State): State => ({
  procs: { ...s.procs }, deleted: [...s.deleted], disabled: [...s.disabled], log: [...s.log],
  online: s.online, unlocked: [...s.unlocked], repaired: [...s.repaired], turns: s.turns, reboots: s.reboots, encrypted: s.encrypted,
});

const fileOf = (stage: Stage, id: string): VFile => {
  const file = stage.files.find((f) => f.id === id);
  if (!file) throw new Error(`unknown file: ${id}`);
  return file;
};
/** 名前を変えるウイルスは、操作のたびに次の名前になる */
export const nameOf = (file: VFile, turns: number): string =>
  file.aliases ? file.aliases[turns % file.aliases.length] : file.name;

const procName = (stage: Stage, procId: string, turns: number): string => {
  const proc = stage.procs.find((p) => p.id === procId);
  return proc ? `${nameOf(fileOf(stage, proc.fileId), turns)} (PID ${proc.pid})` : procId;
};

/** 状態を変えた操作を1回数える。回数制限のある章では時間切れになる */
function spend(stage: Stage, result: Result): Result {
  if (result.outcome !== 'ok' && result.outcome !== 'revived') return result;
  const state = { ...result.state, turns: result.state.turns + 1 };
  if (stage.limit !== undefined && state.turns > stage.limit) {
    return { state, message: '時間切れです。夜明けと同時に、ファイルが暗号化されました。', outcome: 'destroyed' };
  }
  return { ...result, state };
}

/** 動いている書き換え役がいれば、修復したファイルが元に戻される */
function reinfect(stage: Stage, state: State): boolean {
  let undone = false;
  stage.procs
    .filter((p) => state.procs[p.id] === 'running')
    .forEach((p) => p.infects?.forEach((id) => {
      if (!state.repaired.includes(id)) return;
      state.repaired = state.repaired.filter((r) => r !== id);
      state.log.push(`何かが ${fileOf(stage, id).name} を書き換えました`);
      undone = true;
    }));
  return undone;
}

export function setSuspended(stage: Stage, state: State, procId: string, suspended: boolean): Result {
  return spend(stage, setSuspendedOnce(stage, state, procId, suspended));
}

function setSuspendedOnce(stage: Stage, state: State, procId: string, suspended: boolean): Result {
  if (state.procs[procId] === 'stopped') return { state, message: 'すでに終了しています', outcome: 'refused' };
  const proc = stage.procs.find((p) => p.id === procId);
  if (proc && fileOf(stage, proc.fileId).kind === 'system') {
    return { state, message: 'Windowsの中核は一時停止できません', outcome: 'refused' };
  }
  const next = copy(state);
  next.procs[procId] = suspended ? 'suspended' : 'running';
  next.log.push(`${procName(stage, procId, state.turns)} を${suspended ? '一時停止' : '再開'}しました`);
  return { state: next, message: suspended ? '一時停止しました' : '再開しました', outcome: 'ok' };
}

export function kill(stage: Stage, state: State, procId: string): Result {
  return spend(stage, killOnce(stage, state, procId));
}

function killOnce(stage: Stage, state: State, procId: string): Result {
  const proc = stage.procs.find((p) => p.id === procId);
  if (!proc || state.procs[procId] === 'stopped') return { state, message: 'すでに終了しています', outcome: 'refused' };
  const file = fileOf(stage, proc.fileId);
  if (file.kind === 'system') {
    return { state, message: `${file.name} はWindowsの中核でした。画面が真っ青になりました。`, outcome: 'destroyed' };
  }
  if (proc.deadman?.some((id) => state.procs[id] !== 'stopped')) {
    return { state, message: '親が消えたことに子プロセスが気づき、全ファイルを暗号化しました。', outcome: 'destroyed' };
  }
  const next = copy(state);
  next.procs[procId] = 'stopped';
  next.log.push(`${procName(stage, procId, state.turns)} を終了しました`);
  const guard = stage.procs.find((p) => next.procs[p.id] === 'running' && p.guards?.includes(procId));
  if (guard && !next.deleted.includes(proc.fileId)) {
    next.procs[procId] = 'running';
    next.log.push(`${guard.cloaked ? '見えない何か' : procName(stage, guard.id, state.turns)} が ${procName(stage, procId, state.turns)} を起動しました`);
    return { state: next, message: `……終了した直後に、また起動した。${guard.cloaked ? '一覧にない何か' : nameOf(fileOf(stage, guard.fileId), state.turns)} が起こしたようだ。`, outcome: 'revived' };
  }
  return { state: next, message: '終了しました', outcome: 'ok' };
}

export function deleteFile(stage: Stage, state: State, fileId: string): Result {
  return spend(stage, deleteFileOnce(stage, state, fileId));
}

function deleteFileOnce(stage: Stage, state: State, fileId: string): Result {
  const file = fileOf(stage, fileId);
  if (stage.procs.some((p) => p.fileId === fileId && state.procs[p.id] !== 'stopped')) {
    return { state, message: '削除できません。このファイルはプロセスが使用中です。', outcome: 'refused' };
  }
  if (file.kind === 'infected') {
    return { state, message: `${file.name} は書き換えられていても、仕事に必要な部品でした。消すと動かなくなります。`, outcome: 'destroyed' };
  }
  if (file.kind === 'data') return { state, message: 'これは大事な書類です。消すのはやめておきます。', outcome: 'refused' };
  if (file.kind !== 'malware') {
    return { state, message: `${file.name} は正規のファイルでした。PCが正常に動かなくなりました。`, outcome: 'destroyed' };
  }
  if (file.lock && !state.unlocked.includes(fileId)) {
    return { state, message: '削除できません。このファイルは暗証番号で保護されています。', outcome: 'refused' };
  }
  const next = copy(state);
  next.deleted.push(fileId);
  next.log.push(`${file.folder}\\${file.name} を削除しました`);
  if (fetchDeleted(stage, next)) {
    return { state: next, message: '……消した直後に、ネットワークから同じファイルが届いた。', outcome: 'revived' };
  }
  return { state: next, message: '削除しました', outcome: 'ok' };
}

/** 通信がつながっていて取り寄せの登録が生きていれば、消したファイルが戻る */
function fetchDeleted(stage: Stage, state: State): boolean {
  if (!state.online) return false;
  let fetched = false;
  stage.startups
    .filter((s) => !state.disabled.includes(s.id))
    .forEach((s) => s.fetches?.forEach((id) => {
      if (!state.deleted.includes(id)) return;
      state.deleted = state.deleted.filter((d) => d !== id);
      state.log.push(`「${s.name}」が ${fileOf(stage, id).name} をダウンロードしました`);
      fetched = true;
    }));
  return fetched;
}

export function toggleNetwork(stage: Stage, state: State): Result {
  return spend(stage, toggleNetworkOnce(stage, state));
}

function toggleNetworkOnce(stage: Stage, state: State): Result {
  const next = copy(state);
  next.online = !state.online;
  next.log.push(`ネットワークを${next.online ? '接続' : '切断'}しました`);
  fetchDeleted(stage, next);
  return { state: next, message: next.online ? '接続しました' : '切断しました', outcome: 'ok' };
}

export function unlock(stage: Stage, state: State, fileId: string, code: string): Result {
  if (fileOf(stage, fileId).lock !== code.trim()) return { state, message: '暗証番号が違います', outcome: 'refused' };
  const next = copy(state);
  next.unlocked.push(fileId);
  return { state: next, message: '保護が外れました', outcome: 'ok' };
}

export function toggleStartup(stage: Stage, state: State, startupId: string): Result {
  return spend(stage, toggleStartupOnce(stage, state, startupId));
}

function toggleStartupOnce(stage: Stage, state: State, startupId: string): Result {
  const entry = stage.startups.find((s) => s.id === startupId);
  if (!entry) return { state, message: '項目がありません', outcome: 'refused' };
  if (entry.fetches && state.online) {
    return { state, message: '通信中の項目は変更できません', outcome: 'refused' };
  }
  const next = copy(state);
  const off = state.disabled.includes(startupId);
  next.disabled = off ? next.disabled.filter((id) => id !== startupId) : [...next.disabled, startupId];
  next.log.push(`自動起動「${entry.name}」を${off ? '有効' : '無効'}にしました`);
  return { state: next, message: off ? '有効にしました' : '無効にしました', outcome: 'ok' };
}

export function repair(stage: Stage, state: State, fileId: string): Result {
  return spend(stage, repairOnce(stage, state, fileId));
}

function repairOnce(stage: Stage, state: State, fileId: string): Result {
  const file = fileOf(stage, fileId);
  if (stage.procs.some((p) => p.fileId === fileId && state.procs[p.id] !== 'stopped')) {
    return { state, message: '修復できません。このファイルはプロセスが使用中です。', outcome: 'refused' };
  }
  if (file.kind === 'data' || state.repaired.includes(fileId)) return { state, message: '修復の必要はありません', outcome: 'refused' };
  if (file.kind === 'malware') return { state, message: '予備がありません。このファイルは元からここには無いものです。', outcome: 'refused' };
  if (file.kind !== 'infected') {
    return { state, message: `${file.name} は正常でした。古い予備で上書きして、PCが起動しなくなりました。`, outcome: 'destroyed' };
  }
  const next = copy(state);
  next.repaired.push(fileId);
  next.log.push(`${file.name} を予備から修復しました`);
  if (reinfect(stage, next)) {
    return { state: next, message: '……直した直後に、また書き換えられた。', outcome: 'revived' };
  }
  return { state: next, message: '修復しました', outcome: 'ok' };
}

/** 再起動が答え合わせ。仕掛けが1つでも残っていれば、何かが戻ってくる */
export function reboot(stage: Stage, state: State): Result {
  const next = copy(state);
  next.reboots++;
  next.log.push('―― 再起動 ――');
  stage.procs.forEach((p) => {
    next.procs[p.id] = fileOf(stage, p.fileId).kind === 'malware' ? 'stopped' : 'running';
  });

  const launch = (fileId: string, by: string): void => {
    stage.procs
      .filter((p) => p.fileId === fileId && next.procs[p.id] === 'stopped' && !next.deleted.includes(fileId))
      .forEach((p) => {
        next.procs[p.id] = 'running';
        next.log.push(`${by} → ${procName(stage, p.id, next.turns)} が起動`);
        p.guards?.forEach((id) => {
          const child = stage.procs.find((c) => c.id === id);
          if (child) launch(child.fileId, procName(stage, p.id, next.turns));
        });
      });
  };

  // タスクが他の仕掛けを戻すので、有効に戻された項目も順に実行する
  const queue = stage.startups.filter((s) => !next.disabled.includes(s.id));
  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i];
    if (next.deleted.includes(entry.fileId) || fileOf(stage, entry.fileId).kind !== 'malware') continue;
    next.log.push(`${entry.source}「${entry.name}」を実行`);
    entry.infects?.forEach((id) => {
      next.repaired = next.repaired.filter((r) => r !== id);
    });
    entry.restores?.forEach((id) => {
      if (!next.deleted.includes(id)) return;
      next.deleted = next.deleted.filter((d) => d !== id);
      next.log.push(`${fileOf(stage, id).name} が作り直されました`);
    });
    entry.enables?.forEach((id) => {
      const target = stage.startups.find((s) => s.id === id);
      if (!target || !next.disabled.includes(id)) return;
      next.disabled = next.disabled.filter((d) => d !== id);
      next.log.push(`自動起動「${target.name}」が有効に戻りました`);
      queue.push(target);
    });
    launch(entry.fileId, `「${entry.name}」`);
  }

  fetchDeleted(stage, next);
  reinfect(stage, next);

  const broken = stage.startups.find((s) => next.disabled.includes(s.id) && fileOf(stage, s.fileId).kind !== 'malware');
  const malwareLeft = stage.files.some(
    (f) => (f.kind === 'malware' && !next.deleted.includes(f.id)) || (f.kind === 'infected' && !next.repaired.includes(f.id)),
  );
  const trapLeft = stage.startups.some(
    (s) => !next.disabled.includes(s.id) && fileOf(stage, s.fileId).kind === 'malware'
      && (Boolean(s.fetches) || !next.deleted.includes(s.fileId)),
  );
  if (!malwareLeft && !trapLeft) {
    return broken
      ? { state: next, message: `ウイルスは消えましたが、正規の「${broken.name}」まで止まっています。有効に戻してください。`, outcome: 'refused' }
      : { state: next, message: stage.clear, outcome: 'cleared' };
  }
  const running = stage.procs.some((p) => fileOf(stage, p.fileId).kind === 'malware' && next.procs[p.id] !== 'stopped');
  return {
    state: next,
    message: running
      ? '再起動したら、ウイルスがまた動き出した。イベントログに経路が残っています。'
      : '今は静かですが、スキャンに反応があります。ウイルスの部品がまだどこかに残っています。',
    outcome: 'revived',
  };
}
