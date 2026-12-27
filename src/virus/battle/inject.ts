// 対戦中に、仕掛けを1つ端末へ送り込む。駆除できたかの判定もここ。
import { PARTS, type Kit, type Part } from '../daily/modules';
import { createKit } from '../daily/generate';
import { PART_IDS } from '../maker/code';
import type { Stage, State, VProc } from '../types';
import { ATTACKS, type AttackId } from './cards';

export const threatPrefix = (seq: number): string => `t${seq}-`;

export function inject(stage: Stage, state: State, card: AttackId, seq: number, random: () => number): { stage: Stage; state: State } {
  const { part, behavior } = ATTACKS[card];
  const kit: Kit = createKit(random, stage);
  const built: Part = PARTS[PART_IDS.indexOf(part)](kit);
  const pre = threatPrefix(seq);
  const rename = (ids?: string[]) => ids?.map((id) => pre + id);
  const files = built.files.map((f) => ({ ...f, id: pre + f.id }));
  const procs: VProc[] = built.procs.map((p, i) => ({
    ...p, id: pre + p.id, fileId: pre + p.fileId, guards: rename(p.guards), deadman: rename(p.deadman), infects: rename(p.infects),
    behavior: i === 0 ? behavior : undefined,
  }));
  const startups = built.startups.map((s) => ({ ...s, id: pre + s.id, fileId: pre + s.fileId }));
  const connections = built.dials?.map((pid) => ({ pid, dest: '203.0.113.9' })) ?? [];
  return {
    stage: {
      ...stage,
      files: [...stage.files, ...files],
      procs: [...stage.procs, ...procs],
      startups: [...stage.startups, ...startups],
      connections: [...(stage.connections ?? []), ...connections],
    },
    state: {
      ...state,
      procs: { ...state.procs, ...Object.fromEntries(procs.map((p) => [p.id, 'running' as const])) },
      log: [...state.log, ...built.log],
    },
  };
}

/** 偽物のファイルがすべて消え、そのプロセスが止まっていれば駆除完了 */
export function isCleaned(stage: Stage, state: State, seq: number): boolean {
  const pre = threatPrefix(seq);
  return stage.files.filter((f) => f.id.startsWith(pre) && f.kind === 'malware').every((f) => state.deleted.includes(f.id))
    && stage.procs.filter((p) => p.id.startsWith(pre)).every((p) => state.procs[p.id] === 'stopped');
}
