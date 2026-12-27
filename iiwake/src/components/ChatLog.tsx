'use client';

import { useEffect, useRef } from 'react';
import { findCard } from '@/lib/game/cards';
import { interrogation, twistActive } from '@/lib/game/events';
import type { Stage, TurnRecord } from '@/lib/game/types';

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

function OpponentBubble({ name, text }: { name: string; text: string }) {
  return (
    <div className="animate-pop max-w-[85%]">
      <p className="text-[11px] text-ink/60">{name}</p>
      <p className="rounded-2xl rounded-tl-sm border-2 border-ink/15 bg-white px-3 py-2 text-sm">{text}</p>
    </div>
  );
}

function PlayerBubble({ text, cardIds }: { text: string; cardIds: string[] }) {
  return (
    <div className="ml-auto flex max-w-[85%] flex-col items-end gap-1">
      {cardIds.length > 0 && (
        <p className="flex flex-wrap justify-end gap-1 text-[11px]">
          {cardIds.map((id) => (
            <span key={id} className="rounded border border-ink/30 bg-white px-1.5">{findCard(id)?.label}</span>
          ))}
        </p>
      )}
      <p className="rounded-2xl rounded-tr-sm bg-[#a5e07f] px-3 py-2 text-sm break-words whitespace-pre-wrap">{text}</p>
    </div>
  );
}

interface ChatLogProps {
  stage: Stage;
  history: TurnRecord[];
  pendingText: string | null;
  pendingCards: string[];
  /** 途中終了した場合は、次の出来事を出さない */
  ended: boolean;
}

export function ChatLog({ stage, history, pendingText, pendingCards, ended: finished }: ChatLogProps) {
  const end = useRef<HTMLDivElement>(null);
  const lastScore = useRef<HTMLDivElement>(null);
  // 全ターン終えた後も、途中で出た証拠や尋問は会話に残す
  const ended = finished && history.length < stage.maxTurns;
  const started = history.length > 0 || pendingText !== null;

  useEffect(() => {
    // 開始直後は状況説明が読めるよう、送信後だけ動かす。
    // 返事が届いたら採点の行を上端にして、採点と返事の両方が目に入るようにする
    if (!started) return;
    if (pendingText !== null) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    else lastScore.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [started, history.length, pendingText]);

  return (
    <div className="space-y-3" role="log" aria-live="polite">
      <p className="rounded-xl bg-ink px-3 py-2 text-sm text-white">{stage.situation}</p>
      <OpponentBubble name={stage.opponent.name} text={stage.opening} />
      {history.map((turn, index) => (
        <div key={index} className="space-y-2">
          <PlayerBubble text={turn.text} cardIds={turn.cardIds} />
          <div ref={index === history.length - 1 ? lastScore : undefined} className="flex scroll-mt-2 flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className={`rounded-full px-2 py-0.5 text-white ${turn.judgement.angerDelta > 0 ? 'bg-alarm' : 'bg-emerald-700'}`}>
              怒り {signed(turn.judgement.angerDelta)}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-white ${turn.judgement.credibilityDelta < 0 ? 'bg-trust' : 'bg-emerald-700'}`}>
              信用 {signed(turn.judgement.credibilityDelta)}
            </span>
            <span className="font-normal text-ink/70">{turn.judgement.judgeComment}</span>
          </div>
          {turn.judgement.hasContradiction && (
            <p className="animate-shake rounded-lg border-2 border-alarm bg-alarm/10 px-3 py-1.5 text-sm font-bold text-alarm">
              矛盾！ {turn.judgement.contradictionReason}
            </p>
          )}
          {turn.judgement.hitWeakness && (
            <p className="animate-pop rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-bold text-white">
              弱点を突いた！ {stage.weakness.answer}
            </p>
          )}
          <OpponentBubble name={stage.opponent.name} text={turn.judgement.reply} />
          {!ended && index + 1 === stage.twist.afterTurn && twistActive(stage, history.length) && (
            <div className="space-y-2">
              <p className="animate-shake rounded-lg border-2 border-ink bg-note px-3 py-2 text-sm font-bold">
                新しい証拠：{stage.twist.fact.text}
              </p>
              <OpponentBubble name={stage.opponent.name} text={stage.twist.line} />
            </div>
          )}
          {!ended && index + 2 === stage.maxTurns && (
            <div className="space-y-2">
              <p className="rounded-lg bg-alarm px-3 py-1.5 text-center text-sm font-black text-white">最後の尋問</p>
              <OpponentBubble name={stage.opponent.name} text={interrogation(stage, history)!} />
            </div>
          )}
        </div>
      ))}
      {pendingText !== null && (
        <div className="space-y-2">
          <PlayerBubble text={pendingText} cardIds={pendingCards} />
          <p className="animate-pulse text-sm text-ink/60">{stage.opponent.name}が考えています…</p>
        </div>
      )}
      <div ref={end} />
    </div>
  );
}
