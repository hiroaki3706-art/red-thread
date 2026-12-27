import { z } from 'zod';
import { findCard } from './cards';
import { GAUGE_MAX, MAX_CARDS_PER_TURN, TEXT_MAX_LENGTH, TEXT_MIN_LENGTH } from './constants';
import { findStage } from './stages';
import { EMOTIONS } from './types';

const MAX_HISTORY = 5;

/** 上限はクライアントが送り返す履歴の肥大化（＝API料金の悪用）を防ぐため */
export const judgementSchema = z.object({
  angerDelta: z.number(),
  credibilityDelta: z.number(),
  hasContradiction: z.boolean(),
  contradictionReason: z.string().max(300),
  newLieTag: z.string().max(40),
  judgeComment: z.string().max(300),
  reply: z.string().min(1).max(400),
  emotion: z.enum(EMOTIONS),
  hitWeakness: z.boolean().default(false),
});

const cardIdsSchema = z
  .array(z.string().refine((id) => findCard(id) !== undefined, '知らないカードです'))
  .max(MAX_CARDS_PER_TURN);

const textSchema = z.string().trim().min(TEXT_MIN_LENGTH).max(TEXT_MAX_LENGTH);

const stageIdSchema = z.string().refine((id) => findStage(id) !== undefined, '知らないステージです');

const gaugeSchema = z.number().int().min(0).max(GAUGE_MAX);

const historySchema = z
  .array(z.object({ text: textSchema, cardIds: cardIdsSchema, judgement: judgementSchema }))
  .max(MAX_HISTORY);

export const turnRequestSchema = z
  .object({
    stageId: stageIdSchema,
    history: historySchema,
    anger: gaugeSchema,
    credibility: gaugeSchema,
    text: textSchema,
    cardIds: cardIdsSchema,
  })
  .refine((body) => body.history.length < (findStage(body.stageId)?.maxTurns ?? 0), 'このステージは終了しています')
  .refine((body) => {
    const used = [...body.history.flatMap((turn) => turn.cardIds), ...body.cardIds];
    return new Set(used).size === used.length;
  }, '同じカードは一度しか使えません');

export const resultRequestSchema = z.object({
  stageId: stageIdSchema,
  history: historySchema.min(1),
  anger: gaugeSchema,
  credibility: gaugeSchema,
  outcome: z.enum(['cleared', 'timeout', 'enraged', 'exposed']),
});

export type TurnRequest = z.infer<typeof turnRequestSchema>;
export type ResultRequest = z.infer<typeof resultRequestSchema>;
