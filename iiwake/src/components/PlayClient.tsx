'use client';

import dynamic from 'next/dynamic';
import type { JudgeMode } from '@/lib/game/types';

/** 手札の抽選と保存データの復元はブラウザでしかできないため、サーバーでは描画しない */
const GameScreen = dynamic(() => import('./GameScreen').then((module) => module.GameScreen), {
  ssr: false,
  loading: () => <p className="p-8 text-center text-sm">準備しています…</p>,
});

export function PlayClient(props: { stageId: string; mode: JudgeMode }) {
  return <GameScreen {...props} />;
}
