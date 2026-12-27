/**
 * 対戦の状態はブラウザが持つので、判定ごとに署名を付ける。
 * 署名は直前の署名も含むため、途中の差し替えや並べ替えもできない。
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { applyTurn, createGame } from '@/lib/game/rules';
import type { ResultInput, ResultRequest, TurnInput, TurnRequest } from '@/lib/game/schema';
import { findStage } from '@/lib/game/stages';
import type { GameState, Judgement, SealedJudgement } from '@/lib/game/types';
import type { LlmConfig } from '@/lib/llm/providers';

export class SessionError extends Error {}

/** APIキーから作るので、再起動しても対戦を続けられる。お試しモードは料金がかからないので固定値 */
export const sealKey = (config: LlmConfig | null): string =>
  createHmac('sha256', config?.apiKey ?? 'iiwake-mock').update('iiwake-turn').digest('hex');

type Turn = { text: string; cardIds: string[]; judgement: Judgement };

export function sealTurn(key: string, stageId: string, previous: string, turn: Turn): string {
  const j = turn.judgement;
  const payload = [
    stageId, previous, turn.text, turn.cardIds,
    j.angerDelta, j.credibilityDelta, j.hasContradiction, j.contradictionReason,
    j.newLieTag, j.judgeComment, j.reply, j.emotion, j.hitWeakness,
  ];
  return createHmac('sha256', key).update(JSON.stringify(payload)).digest('base64url');
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** 署名を確かめながら最初から計算し直す */
function replay(key: string, { stageId, history }: ResultRequest | TurnRequest): GameState {
  const stage = findStage(stageId)!;
  let state = createGame(stage, []);
  let previous = '';
  for (const record of history) {
    if (state.outcome || !same(record.seal, sealTurn(key, stageId, previous, record))) {
      throw new SessionError('会話の記録が一致しません');
    }
    state = applyTurn(stage, state, record);
    previous = record.seal;
  }
  return state;
}

export function openTurn(key: string, request: TurnRequest): TurnInput {
  const { anger, credibility, outcome } = replay(key, request);
  if (outcome) throw new SessionError('このステージは終了しています');
  return { ...request, anger, credibility };
}

export function openResult(key: string, request: ResultRequest): ResultInput {
  const { anger, credibility, outcome } = replay(key, request);
  if (!outcome) throw new SessionError('このステージはまだ終わっていません');
  return { ...request, anger, credibility, outcome };
}

export function closeTurn(key: string, request: TurnRequest, judgement: Judgement): SealedJudgement {
  const previous = request.history.at(-1)?.seal ?? '';
  return { judgement, seal: sealTurn(key, request.stageId, previous, { ...request, judgement }) };
}
