'use client';

import Link from 'next/link';
import { useState } from 'react';
import { OUTCOME_LABEL, withPlayUrl } from '@/lib/game/share';
import { nextStage } from '@/lib/game/stages';
import type { Outcome, ResultSummary, Stage } from '@/lib/game/types';

const SHARE_URL = 'https://twitter.com/intent/tweet?text=';

const button = 'block w-full rounded-full border-2 border-ink px-4 py-3 text-center font-bold';

interface ResultScreenProps {
  stage: Stage;
  outcome: Outcome;
  result: ResultSummary;
  onRestart: () => void;
}

export function ResultScreen({ stage, outcome, result, onRestart }: ResultScreenProps) {
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle');
  const following = nextStage(stage);
  const cleared = outcome === 'cleared';
  // この画面はブラウザでだけ描画される
  const shareText = withPlayUrl(result.shareText, window.location.href);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopyState('done');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-4 px-4 py-8">
      <div className="animate-pop rounded-2xl border-2 border-ink bg-white p-6 text-center shadow-[6px_6px_0_var(--color-ink)]">
        <p className={`text-lg font-black ${cleared ? 'text-emerald-700' : 'text-alarm'}`}>{OUTCOME_LABEL[outcome]}</p>
        <p className="mt-2 text-7xl font-black" aria-label={`ランク${result.rank}`}>{result.rank}</p>
        <h1 className="mt-2 text-xl font-bold">「{result.nickname}」</h1>
        <p className="mt-3 text-sm">{result.comment}</p>
        {result.worstLie && (
          <p className="mt-4 rotate-1 bg-note px-3 py-2 text-sm font-bold shadow">
            一番ヤバかった嘘：{result.worstLie}
          </p>
        )}
      </div>

      <pre className="rounded-xl bg-ink/5 p-3 text-xs break-words whitespace-pre-wrap">{shareText}</pre>
      <a href={SHARE_URL + encodeURIComponent(shareText)} target="_blank" rel="noopener noreferrer" className={`${button} bg-ink text-white`}>
        Xでシェアする
      </a>
      <button type="button" onClick={copy} className={`${button} bg-white`}>
        {copyState === 'done' ? 'コピーしました ✓' : '結果の文章をコピー'}
      </button>
      {copyState === 'failed' && (
        <p role="alert" className="text-sm text-alarm">ブラウザがコピーを許可しませんでした。上の文章を長押し（またはドラッグ）して選んでください。</p>
      )}
      {cleared && following && (
        <Link href={`/play/${following.id}`} className={`${button} bg-alarm text-white`}>
          次のステージへ：{following.title}
        </Link>
      )}
      <button type="button" onClick={onRestart} className={`${button} ${cleared ? 'bg-white' : 'bg-alarm text-white'}`}>
        もう一度、言い訳する
      </button>
      <Link href="/" className="block text-center text-sm underline">ステージ選択へ戻る</Link>
    </main>
  );
}
