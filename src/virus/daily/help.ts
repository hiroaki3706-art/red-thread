// 本日の感染の手助け。一覧との照合と、解き方の文章化。
import type { Stage } from '../types';
import type { Step } from './modules';

export type Verdict = 'listed' | 'mismatch' | 'unlisted';

export const VERDICT_TEXT: Record<Verdict, string> = {
  listed: '✅ 一覧と一致（名前・置き場所・ハッシュ）',
  mismatch: '⚠️ 名前と置き場所は一覧にあるが、ハッシュが違う',
  unlisted: '❌ 一覧にない',
};

export function verify(stage: Stage, fileId: string): Verdict {
  const list = stage.files.find((f) => f.id === 'list')?.content ?? '';
  const file = stage.files.find((f) => f.id === fileId);
  if (!file) return 'unlisted';
  const rows = list.split('\n');
  if (rows.includes(`${file.name}  ${file.folder}  ${file.hash}`)) return 'listed';
  return rows.some((row) => row.startsWith(`${file.name}  ${file.folder}  `)) ? 'mismatch' : 'unlisted';
}

export function describeStep(stage: Stage, [op, id]: Step): string {
  if (op === 'offline') return 'ネットワークを切断する';
  if (op === 'off') return `自動起動「${stage.startups.find((s) => s.id === id)?.name}」を無効にする`;
  if (op === 'suspend' || op === 'kill') {
    const proc = stage.procs.find((p) => p.id === id);
    const name = stage.files.find((f) => f.id === proc?.fileId)?.name;
    const where = proc?.cloaked ? '（通信モニタで PID を指定）' : '';
    return `${name}（PID ${proc?.pid}）を${op === 'kill' ? '終了する' : '一時停止する'}${where}`;
  }
  const file = stage.files.find((f) => f.id === id);
  const where = file?.hidden ? '（隠しファイル）' : '';
  return `${file?.folder}\\${file?.name}${where} を${op === 'repair' ? '予備から修復する' : '削除する'}`;
}
