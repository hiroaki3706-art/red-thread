import { StageList } from '@/components/StageList';
import { ModeBadge } from '@/components/ModeBadge';
import { APP_NAME } from '@/lib/game/constants';
import { resolveLlmConfig } from '@/lib/llm/providers';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-4xl font-black tracking-tight">{APP_NAME}</h1>
        <p className="mt-2 text-base">やらかした直後から始まる。手札の「状況」と自分の言葉で、相手を説得せよ。</p>
        <ModeBadge mode={resolveLlmConfig(process.env) ? 'ai' : 'mock'} />
      </header>
      <ol className="mb-6 space-y-1 rounded-xl border-2 border-ink/15 bg-white/60 p-4 text-sm">
        <li>① カードを0〜2枚選んで、言い訳を書いて送る</li>
        <li>② 最後のターンで<b className="text-alarm">怒り</b>が目標以下なら成功</li>
        <li>③ 途中で新しい証拠が出て、最後は嘘を突きつける尋問がある</li>
        <li>④ 相手には隠れた弱点がある。当てると一気に怒りが下がる</li>
        <li>⑤ 嘘が矛盾すると<b className="text-trust">信用残高</b>が減り、0になると即終了</li>
      </ol>
      <StageList />
    </main>
  );
}
