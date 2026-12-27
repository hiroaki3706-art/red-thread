'use client';

import { useEffect } from 'react';
import { findCard } from '@/lib/game/cards';
import { MAX_CARDS_PER_TURN, TEXT_MAX_LENGTH } from '@/lib/game/constants';

interface ComposerProps {
  hand: string[];
  selected: string[];
  draft: string;
  sending: boolean;
  canSend: boolean;
  isLastTurn: boolean;
  onToggle: (id: string) => void;
  onDraft: (value: string) => void;
  onSend: () => void;
}

export function Composer({ hand, selected, draft, sending, canSend, isLastTurn, onToggle, onDraft, onSend }: ComposerProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLTextAreaElement || event.metaKey || event.ctrlKey || event.altKey) return;
      const id = hand[Number(event.key) - 1];
      if (id) onToggle(id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hand, onToggle]);

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <p className={`text-[11px] text-ink/60 ${selected.length > 0 ? 'hidden sm:block' : ''}`}>
        手札（{MAX_CARDS_PER_TURN}枚まで・使い切り）　<span className="text-alarm">赤</span>は強引な嘘：効果大だが信用が減る
      </p>
      {/* スマホはカード内に説明が入らず、ツールチップも出せないので、選んだカードの説明をここに出す */}
      {selected.length > 0 && (
        <ul className="text-[11px] text-ink/70 sm:hidden" aria-live="polite">
          {selected.map((id) => (
            <li key={id}>
              <b>{findCard(id)?.label}</b>：{findCard(id)?.hint}
            </li>
          ))}
        </ul>
      )}
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {hand.map((id, index) => {
          const card = findCard(id);
          if (!card) return null;
          const active = selected.includes(id);
          const bold = card.kind === 'bold';
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={active}
                disabled={sending || (!active && selected.length >= MAX_CARDS_PER_TURN)}
                onClick={() => onToggle(id)}
                title={`${card.hint}（キー${index + 1}）`}
                className={`flex h-full min-h-11 w-full sm:min-h-14 flex-col items-center justify-center rounded-lg border-2 px-1 py-1 text-center text-xs leading-tight font-bold transition disabled:opacity-40 ${
                  bold ? 'border-alarm' : 'border-ink/40'
                } ${active ? '-translate-y-1 bg-note shadow-md' : 'bg-white'}`}
              >
                {card.label}
                <span className="mt-0.5 hidden text-[10px] font-normal text-ink/60 sm:block">{card.hint}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-end gap-2">
        <label className="sr-only" htmlFor="excuse">言い訳の文章</label>
        <textarea
          id="excuse"
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }}
          maxLength={TEXT_MAX_LENGTH}
          readOnly={sending}
          rows={2}
          placeholder="例：申し訳ありません、実は…"
          className="min-w-0 flex-1 resize-none rounded-xl border-2 border-ink/30 bg-white px-3 py-2 text-base focus:border-trust focus:outline-none"
        />
        <button
          type="submit"
          disabled={!canSend}
          className="rounded-xl bg-alarm px-4 py-3 font-black text-white shadow-[3px_3px_0_var(--color-ink)] disabled:bg-ink/30 disabled:shadow-none"
        >
          {sending ? '判定中…' : isLastTurn ? '最後の言い訳' : '言い訳する'}
        </button>
      </div>
      <p className="flex justify-between text-[11px] leading-none text-ink/50">
        <span className="pointer-coarse:invisible">⌘/Ctrl＋Enterで送信・数字キーでカード選択</span>
        <span className="tabular-nums">{draft.length}/{TEXT_MAX_LENGTH}</span>
      </p>
    </form>
  );
}
