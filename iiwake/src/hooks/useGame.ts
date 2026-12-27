'use client';

import { useEffect, useRef, useState } from 'react';
import { requestResult, requestTurn } from '@/lib/client/api';
import { loadSave, recordRank, writeSave, type SaveData } from '@/lib/client/storage';
import { dealHand } from '@/lib/game/cards';
import { MAX_CARDS_PER_TURN, TEXT_MIN_LENGTH } from '@/lib/game/constants';
import { applyTurn, createGame } from '@/lib/game/rules';
import type { Stage } from '@/lib/game/types';

const freshSave = (stage: Stage): SaveData => ({
  version: 1,
  game: createGame(stage, dealHand()),
  draft: '',
  result: null,
});

export function useGame(stage: Stage) {
  const [initial] = useState(() => loadSave(stage.id));
  const [save, setSave] = useState<SaveData>(() => initial ?? freshSave(stage));
  const [selected, setSelected] = useState<string[]>([]);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 「最初から」を押した後に届いた古い応答を捨てるための番号 */
  const session = useRef(0);
  const busy = useRef(false);

  useEffect(() => writeSave(stage.id, save), [stage.id, save]);

  const { game, draft, result } = save;
  const canSend = !game.outcome && pendingText === null && draft.trim().length >= TEXT_MIN_LENGTH;

  const setDraft = (value: string) => setSave((current) => ({ ...current, draft: value }));

  const toggleCard = (id: string) => {
    if (game.outcome || pendingText !== null) return;
    setSelected((current) => {
      if (current.includes(id)) return current.filter((card) => card !== id);
      return current.length < MAX_CARDS_PER_TURN ? [...current, id] : current;
    });
  };

  async function send() {
    if (!canSend || busy.current) return;
    busy.current = true;
    const ticket = session.current;
    const text = draft.trim();
    const cardIds = selected;
    setError(null);
    setPendingText(text);
    try {
      const judgement = await requestTurn({
        stageId: stage.id,
        history: game.history,
        anger: game.anger,
        credibility: game.credibility,
        text,
        cardIds,
      });
      if (ticket !== session.current) return;
      setSave((current) => ({
        ...current,
        game: applyTurn(stage, current.game, { text, cardIds, judgement }),
        draft: '',
      }));
      setSelected([]);
    } catch (cause) {
      if (ticket === session.current) setError((cause as Error).message);
    } finally {
      if (ticket === session.current) {
        busy.current = false;
        setPendingText(null);
      }
    }
  }

  async function showResult() {
    if (!game.outcome || busy.current) return;
    busy.current = true;
    const ticket = session.current;
    setError(null);
    setLoadingResult(true);
    try {
      const summary = await requestResult({
        stageId: stage.id,
        history: game.history,
        anger: game.anger,
        credibility: game.credibility,
        outcome: game.outcome,
      });
      if (ticket !== session.current) return;
      recordRank(stage.id, summary.rank);
      setSave((current) => ({ ...current, result: summary }));
    } catch (cause) {
      if (ticket === session.current) setError((cause as Error).message);
    } finally {
      if (ticket === session.current) {
        busy.current = false;
        setLoadingResult(false);
      }
    }
  }

  function restart() {
    session.current += 1;
    busy.current = false;
    setSave(freshSave(stage));
    setSelected([]);
    setPendingText(null);
    setLoadingResult(false);
    setError(null);
  }

  return {
    game,
    draft,
    result,
    selected,
    pendingText,
    loadingResult,
    error,
    canSend,
    resumed: Boolean(initial && initial.game.history.length > 0),
    setDraft,
    toggleCard,
    send,
    showResult,
    restart,
  };
}
