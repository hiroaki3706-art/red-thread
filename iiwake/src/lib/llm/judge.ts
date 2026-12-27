import { z } from 'zod';
import { weaknessFound } from '@/lib/game/events';
import { enforceRules, rankOf } from '@/lib/game/rules';
import { judgementSchema, type ResultRequest, type TurnRequest } from '@/lib/game/schema';
import { buildShareText } from '@/lib/game/share';
import { findStage } from '@/lib/game/stages';
import type { Judgement, ResultSummary } from '@/lib/game/types';
import { mockJudge, mockSummary } from './mock';
import { buildResultPrompt, buildTurnPrompt } from './prompt';
import { generateJson, type LlmConfig } from './providers';

const clip = (max: number) => z.string().transform((value) => value.slice(0, max));

/** AIは文字数の指示を超えることがあるので、弾かずに切り詰める */
const llmJudgementSchema = judgementSchema.extend({
  hitWeakness: z.boolean(),
  contradictionReason: clip(300),
  newLieTag: clip(40),
  judgeComment: clip(300),
  reply: z.string().min(1).transform((value) => value.slice(0, 400)),
});

const llmSummarySchema = z.object({ nickname: clip(30), comment: clip(200), worstLie: clip(40) });

export async function judgeTurn(config: LlmConfig | null, request: TurnRequest): Promise<Judgement> {
  const raw = config
    ? llmJudgementSchema.parse(await generateJson(config, buildTurnPrompt(request)))
    : mockJudge(request);
  return enforceRules(raw, request.cardIds, weaknessFound(request.history));
}

export async function summarize(config: LlmConfig | null, request: ResultRequest): Promise<ResultSummary> {
  const stage = findStage(request.stageId)!;
  const { nickname, comment, worstLie } = config
    ? llmSummarySchema.parse(await generateJson(config, buildResultPrompt(request)))
    : mockSummary(request);
  const rank = rankOf(request.outcome, request.anger, request.credibility);
  return {
    rank,
    nickname,
    comment,
    worstLie,
    shareText: buildShareText(stage, request.outcome, rank, nickname, worstLie),
  };
}
