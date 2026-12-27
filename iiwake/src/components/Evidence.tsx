import { activeFacts, weaknessFound } from '@/lib/game/events';
import type { Stage, TurnRecord } from '@/lib/game/types';

const TILT = ['-rotate-1', 'rotate-1', '-rotate-2', 'rotate-2', 'rotate-0'];

export function Evidence({ stage, history }: { stage: Stage; history: TurnRecord[] }) {
  const lies = history.filter((turn) => turn.judgement.newLieTag);
  return (
    <div className="space-y-3 text-xs">
      <section>
        <h2 className="mb-1 font-bold text-alarm">動かぬ証拠（否定すると危険）</h2>
        <ul className="space-y-1">
          {activeFacts(stage, history.length).map((fact) => (
            <li key={fact.text} className="border-l-4 border-alarm bg-white px-2 py-1">{fact.text}</li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-1 font-bold text-emerald-700">相手の弱点（当てると大きく下がる・1回）</h2>
        <p className="border-l-4 border-emerald-700 bg-white px-2 py-1">
          {weaknessFound(history) ? `発見：${stage.weakness.answer}` : `？？？　ヒント：${stage.weakness.hint}`}
        </p>
      </section>
      <section>
        <h2 className="mb-1 font-bold">あなたがついた嘘</h2>
        {lies.length === 0 ? (
          <p className="text-ink/60">まだありません。送るたびに付箋が増えます。</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {lies.map((turn, index) => (
              <li
                key={index}
                className={`animate-pop bg-note px-2 py-1.5 font-bold shadow ${TILT[index % TILT.length]} ${turn.judgement.hasContradiction ? 'outline-2 outline-alarm' : ''}`}
              >
                {turn.judgement.newLieTag}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
