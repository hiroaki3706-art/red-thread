'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { readBestRaw } from '@/lib/client/storage';
import { STAGES } from '@/lib/game/stages';
import type { Rank } from '@/lib/game/types';

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

export function StageList() {
  const raw = useSyncExternalStore(subscribe, readBestRaw, () => '{}');
  let best: Record<string, Rank> = {};
  try {
    best = JSON.parse(raw) ?? {};
  } catch {
    // 壊れた記録は表示しない
  }

  return (
    <ul className="space-y-3">
      {STAGES.map((stage) => (
        <li key={stage.id}>
          <Link
            href={`/play/${stage.id}`}
            className="block rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_var(--color-ink)] transition hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-trust"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span>
                ステージ{stage.number}
                <span className="ml-2 text-alarm" aria-label={`難易度${stage.difficulty}`}>
                  {'★'.repeat(stage.difficulty)}
                  {'☆'.repeat(3 - stage.difficulty)}
                </span>
                <span className="ml-2 font-normal">{stage.maxTurns}ターン</span>
              </span>
              <span className={best[stage.id] ? 'rounded bg-note px-2 py-0.5' : 'text-ink/50'}>
                {best[stage.id] ? `自己ベスト ${best[stage.id]}` : '未挑戦'}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold">{stage.title}</h2>
            <p className="mt-1 text-sm text-ink/70">{stage.situation}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
