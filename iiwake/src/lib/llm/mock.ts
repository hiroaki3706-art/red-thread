/**
 * APIキーがなくても駆け引きが成り立つようにする簡易判定。
 * 文章の意味は読めないので、キーワードとカードの組み合わせだけで採点する。
 */
import { cardsByIds, findCard } from '@/lib/game/cards';
import { BOLD_CARD_COST } from '@/lib/game/constants';
import type { ResultRequest, TurnRequest } from '@/lib/game/schema';
import { activeFacts, weaknessFound } from '@/lib/game/events';
import { enforceRules } from '@/lib/game/rules';
import { findStage } from '@/lib/game/stages';
import type { Emotion, Judgement } from '@/lib/game/types';
import { MOCK_CLOSINGS, MOCK_QUESTIONS } from './mockLines';

const APOLOGY = /(ごめん|すみません|すいません|申し訳|反省|お詫び)/;
const ATTITUDE = /(うるさ|知らない(し|よ)|別に|お前|しつこ|そっちこそ|逆に|どうでも)/;
const DETAIL = /(\d|[一二三四五六七八九十]+(時|分|人|回)|駅|病院|先生|母|父|警察|証明)/;

const CARD_CONFLICTS: ReadonlyArray<readonly [string, string, string]> = [
  ['amnesia', 'secret', '記憶がないのに、秘密は覚えていた'],
  ['amnesia', 'miscom', '記憶がないのに、行き違いの中身を知っている'],
  ['amnesia', 'train', '記憶がないのに、電車のことは覚えていた'],
  ['doppel', 'sick', '別人の仕業なのに、本人の体調が理由になった'],
  ['doppel', 'amnesia', '別人の仕業なら、記憶をなくす必要がない'],
  ['yours', 'secret', '勘違いと言った後で、隠し事を認めた'],
  ['phone', 'doppel', '機械の故障だったはずが、別人の仕業になった'],
];

const SHORT_TEXT = 15;
const DETAILED_TEXT = 30;

function findCardConflict(previous: string[], current: string[]): string {
  const hit = CARD_CONFLICTS.find(
    ([a, b]) =>
      (current.includes(a) && (previous.includes(b) || current.includes(b))) ||
      (current.includes(b) && previous.includes(a)),
  );
  return hit ? hit[2] : '';
}

function pickEmotion(anger: number, delta: number, contradiction: boolean): Emotion {
  if (anger >= 100) return 'exploded';
  if (contradiction) return 'angry';
  if (delta <= -15) return 'relieved';
  if (delta > 0) return 'angry';
  return delta < -5 ? 'neutral' : 'suspicious';
}

function comment(delta: number, contradiction: boolean, length: number): string {
  if (contradiction) return '話の辻褄が合っていない。';
  if (delta > 0) return '火に油を注いだ。';
  if (length < SHORT_TEXT) return '短すぎて誠意が伝わらない。';
  return delta <= -18 ? 'かなり効いている。この路線を崩さずに。' : '苦しいが、一応筋は通っている。';
}

export function mockJudge(request: TurnRequest): Judgement {
  const stage = findStage(request.stageId)!;
  const { text, cardIds, history } = request;
  const cards = cardsByIds(cardIds);
  const boldCount = cards.filter((card) => card.kind === 'bold').length;
  const previousCards = history.flatMap((turn) => turn.cardIds);

  const brokenFact = activeFacts(stage, history.length).find((fact) => fact.denial.test(text));
  const conflict = findCardConflict(previousCards, cardIds);
  const repeated = history.some((turn) => turn.text === text);
  const contradictionReason = brokenFact
    ? `確定している事実「${brokenFact.text}」と食い違っている`
    : conflict;
  const hasContradiction = contradictionReason !== '';

  let angerDelta = boldCount > 0 ? -22 : cards.length > 0 ? -11 : -4;
  if (APOLOGY.test(text)) angerDelta -= 8;
  if (DETAIL.test(text) && text.length >= DETAILED_TEXT) angerDelta -= 5;
  if (text.length < SHORT_TEXT) angerDelta += 14;
  if (ATTITUDE.test(text)) angerDelta += 34;
  if (repeated) angerDelta += 25;
  if (hasContradiction) angerDelta += 28;

  let credibilityDelta = -BOLD_CARD_COST * boldCount - (cards.length - boldCount) * 3;
  // 強引な嘘を重ねるほど苦しくなる
  if (boldCount > 0 && cardsByIds(previousCards).some((card) => card.kind === 'bold')) credibilityDelta -= 12;
  if (brokenFact) credibilityDelta -= 35;
  else if (conflict) credibilityDelta -= 22;

  const mainCard = cards.find((card) => card.kind === 'bold') ?? cards[0];
  const question = MOCK_QUESTIONS[stage.id][mainCard?.id ?? 'none'];
  const reply = brokenFact
    ? brokenFact.rebuttal
    : conflict
      ? `待って、話がおかしい。${conflict}よね？`
      : repeated
        ? 'それはさっき聞いた。同じ話を繰り返さないで。'
        : question;

  const lie = cards.map((card) => findCard(card.id)!.label).join('と');
  const judgement: Judgement = {
    angerDelta,
    credibilityDelta,
    hasContradiction,
    contradictionReason,
    newLieTag: lie ? `${lie}のせいにした`.slice(0, 40) : '',
    judgeComment: comment(angerDelta, hasContradiction, text.length),
    reply,
    emotion: pickEmotion(request.anger + angerDelta, angerDelta, hasContradiction),
    hitWeakness: stage.weakness.pattern.test(text),
  };
  if (history.length + 1 < stage.maxTurns) return judgement;

  const forgiven = request.anger + enforceRules(judgement, cardIds, weaknessFound(history)).angerDelta <= stage.clearAnger;
  const closing = MOCK_CLOSINGS[stage.id][forgiven ? 'ok' : 'ng'];
  return { ...judgement, reply: closing, emotion: forgiven ? 'relieved' : 'angry' };
}

const NICKNAMES = {
  cleared: '言い逃れの達人',
  timeout: 'あと一歩の弁解人',
  enraged: '火に油の給油係',
  exposed: '自分の嘘で転ぶ人',
} as const;

const COMMENTS = {
  cleared: '最後まで話を崩さず乗り切った。今回だけは許されたようだ。',
  timeout: '致命傷は避けたが、怒りは収まらなかった。謝罪と具体性をもう一押し。',
  enraged: '相手の怒りが限界を超えた。開き直りや短い返事は禁物。',
  exposed: '嘘と嘘がぶつかった。前に何を言ったか、付箋を見直そう。',
} as const;

export function mockSummary(request: ResultRequest) {
  const lies = request.history.map((turn) => turn.judgement).filter((judgement) => judgement.newLieTag);
  const worst = [...lies].sort((a, b) => a.credibilityDelta - b.credibilityDelta)[0];
  return {
    nickname: NICKNAMES[request.outcome],
    comment: COMMENTS[request.outcome],
    worstLie: worst?.newLieTag ?? '',
  };
}
