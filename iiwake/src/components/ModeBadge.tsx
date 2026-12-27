import type { JudgeMode } from '@/lib/game/types';

export function ModeBadge({ mode }: { mode: JudgeMode }) {
  if (mode === 'ai') return null;
  return (
    <p className="mt-2 inline-block rounded-full border border-ink/30 px-3 py-1 text-xs">
      お試しモード：AIを使わず、キーワードで簡易判定しています
    </p>
  );
}
