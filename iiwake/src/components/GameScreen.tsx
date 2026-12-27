'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useGame } from '@/hooks/useGame';
import { activeFacts } from '@/lib/game/events';
import { OUTCOME_LABEL } from '@/lib/game/share';
import { findStage } from '@/lib/game/stages';
import type { JudgeMode } from '@/lib/game/types';
import { ChatLog } from './ChatLog';
import { Composer } from './Composer';
import { Evidence } from './Evidence';
import { Gauge } from './Gauge';
import { OpponentFace } from './OpponentFace';
import { ResultScreen } from './ResultScreen';

export function GameScreen({ stageId, mode }: { stageId: string; mode: JudgeMode }) {
  const stage = findStage(stageId)!;
  const g = useGame(stage);
  const { game } = g;
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  if (game.outcome && g.result) {
    return <ResultScreen stage={stage} outcome={game.outcome} result={g.result} onRestart={g.restart} />;
  }

  const emotion = game.history.at(-1)?.judgement.emotion ?? 'angry';
  const turn = Math.min(game.history.length + 1, stage.maxTurns);
  const lieCount = game.history.filter((record) => record.judgement.newLieTag).length;

  const restart = () => {
    if (window.confirm('このステージを最初からやり直しますか？ 今の会話は消えます。')) g.restart();
  };

  return (
    <main className="mx-auto flex h-dvh max-w-5xl flex-col lg:flex-row lg:gap-4 lg:px-4">
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="space-y-2 border-b-2 border-ink/10 px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <Link href="/" className="underline">← ステージ選択</Link>
            <span className="truncate font-bold">{stage.title}</span>
            <button type="button" onClick={restart} className="underline">最初から</button>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 sm:h-20 sm:w-20">
              <OpponentFace look={stage.opponent.look} emotion={emotion} name={stage.opponent.name} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex justify-between text-xs">
                <b>{stage.opponent.name}</b>
                <b className="rounded bg-ink px-2 text-white">ターン {turn} / {stage.maxTurns}</b>
              </p>
              <Gauge label="怒り" value={game.anger} barClass="bg-alarm" goal={stage.clearAnger} note={`${stage.clearAnger}以下で成功`} />
              <Gauge label="信用残高" value={game.credibility} barClass="bg-trust" note="0で即終了" />
            </div>
          </div>
          <button
            type="button"
            aria-expanded={evidenceOpen}
            onClick={() => setEvidenceOpen((open) => !open)}
            className="w-full rounded-lg bg-white px-2 py-1 text-xs font-bold lg:hidden"
          >
            証拠 {activeFacts(stage, game.history.length).length}件・弱点・嘘の付箋 {lieCount}枚を{evidenceOpen ? '閉じる ▲' : '見る ▼'}
          </button>
          {evidenceOpen && (
            <div className="max-h-40 overflow-y-auto lg:hidden">
              <Evidence stage={stage} history={game.history} />
            </div>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {g.resumed && game.history.length > 0 && !game.outcome && (
            <p className="mb-2 text-center text-[11px] text-ink/50">前回の続きから再開しています</p>
          )}
          {mode === 'mock' && game.history.length === 0 && (
            <p className="mb-2 text-center text-[11px] text-ink/50">お試しモード：キーワードによる簡易判定です</p>
          )}
          <ChatLog stage={stage} history={game.history} pendingText={g.pendingText} pendingCards={g.selected} ended={game.outcome !== null} />
        </div>

        <footer className="border-t-2 border-ink/10 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {g.error && (
            <p role="alert" className="mb-2 rounded-lg bg-alarm/10 px-3 py-2 text-sm text-alarm">{g.error}</p>
          )}
          {game.outcome ? (
            <div className="space-y-2 py-2 text-center">
              <p className="text-lg font-black">{OUTCOME_LABEL[game.outcome]}</p>
              <button
                type="button"
                onClick={g.showResult}
                disabled={g.loadingResult}
                className="w-full rounded-full bg-ink px-4 py-3 font-bold text-white disabled:opacity-50"
              >
                {g.loadingResult ? '総評をまとめています…' : '結果を見る'}
              </button>
            </div>
          ) : (
            <Composer
              hand={game.hand}
              selected={g.selected}
              draft={g.draft}
              sending={g.pendingText !== null}
              canSend={g.canSend}
              isLastTurn={turn === stage.maxTurns}
              onToggle={g.toggleCard}
              onDraft={g.setDraft}
              onSend={g.send}
            />
          )}
        </footer>
      </div>
      <aside className="hidden w-72 shrink-0 overflow-y-auto py-4 lg:block">
        <Evidence stage={stage} history={game.history} />
      </aside>
    </main>
  );
}
