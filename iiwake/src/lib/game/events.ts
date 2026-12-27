/** 会話の途中で起きる出来事。サーバーと画面の両方が、ターン数と履歴だけから同じ結果を出す */
import type { Stage, TurnRecord } from './types';

export const twistActive = (stage: Stage, turnsPlayed: number) => turnsPlayed >= stage.twist.afterTurn;

/** その時点で「動かぬ証拠」になっているもの */
export function activeFacts(stage: Stage, turnsPlayed: number) {
  return twistActive(stage, turnsPlayed) ? [...stage.facts, stage.twist.fact] : [...stage.facts];
}

/** 最後のターンの前に、ついた嘘を並べて突きつける。まだその時でなければ null */
export function interrogation(stage: Stage, history: readonly TurnRecord[]): string | null {
  if (history.length < stage.maxTurns - 1) return null;
  const worst = history
    .slice(0, stage.maxTurns - 1)
    .map((turn) => turn.judgement)
    .filter((judgement) => judgement.newLieTag)
    .sort((a, b) => a.credibilityDelta - b.credibilityDelta)
    .map((judgement) => judgement.newLieTag);
  const [first, second] = [...new Set(worst)];
  if (second) return `最後に確認させて。「${first}」と「${second}」、両方本当なら、どういうことになる？`;
  if (first) return `最後に確認させて。「${first}」。本当に、それで間違いないんだね？`;
  return '最後に聞くよ。まだ肝心の理由を聞いていない。結局、何があったの？';
}

export const weaknessFound = (history: readonly TurnRecord[]) => history.some((turn) => turn.judgement.hitWeakness);
