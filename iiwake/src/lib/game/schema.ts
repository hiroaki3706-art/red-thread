import { z } from 'zod';
import { findCard } from './cards';
import { GAUGE_MAX, MAX_CARDS_PER_TURN, TEXT_MAX_LENGTH, TEXT_MIN_LENGTH } from './constants';
import { findStage } from './stages';
import { EMOTIONS, RANKS, type Outcome } from './types';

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

const outcomeSchema = z.enum(['cleared', 'timeout', 'enraged', 'exposed']);

const cardIdsSchema = z
  .array(z.string().refine((id) => findCard(id) !== undefined, '知らないカードです'))
  .max(MAX_CARDS_PER_TURN);

const textSchema = z.string().trim().min(TEXT_MIN_LENGTH).max(TEXT_MAX_LENGTH);

const stageIdSchema = z.string().refine((id) => findStage(id) !== undefined, '知らないステージです');

const historySchema = z
  .array(z.object({ text: textSchema, cardIds: cardIdsSchema, judgement: judgementSchema, seal: z.string().max(100) }))
  .max(MAX_HISTORY);

/** 怒り・信用・結末は受け取らない。サーバーが署名つきの履歴から計算し直す */
export const turnRequestSchema = z
  .object({
    stageId: stageIdSchema,
    history: historySchema,
    text: textSchema,
    cardIds: cardIdsSchema,
  })
  .refine((body) => {
    const used = [...body.history.flatMap((turn) => turn.cardIds), ...body.cardIds];
    return new Set(used).size === used.length;
  }, '同じカードは一度しか使えません');

export const resultRequestSchema = z.object({
  stageId: stageIdSchema,
  history: historySchema.min(1),
});

const gaugeSchema = z.number().int().min(0).max(GAUGE_MAX);

/** ブラウザに保存した対戦データ。形が違うものは読み込まない */
export const saveSchema = z.object({
  version: z.literal(2),
  game: z.object({
    stageId: stageIdSchema,
    hand: z.array(z.string()),
    history: historySchema,
    anger: gaugeSchema,
    credibility: gaugeSchema,
    outcome: outcomeSchema.nullable(),
  }),
  draft: z.string(),
  result: z
    .object({
      rank: z.enum(RANKS),
      nickname: z.string(),
      comment: z.string(),
      worstLie: z.string(),
      shareText: z.string(),
    })
    .nullable(),
});

export type SaveData = z.infer<typeof saveSchema>;
export type TurnRequest = z.infer<typeof turnRequestSchema>;
export type ResultRequest = z.infer<typeof resultRequestSchema>;

/** 判定に渡す形。数値はサーバーが計算したもの */
export type TurnInput = TurnRequest & { anger: number; credibility: number };
export type ResultInput = ResultRequest & { anger: number; credibility: number; outcome: Outcome };
