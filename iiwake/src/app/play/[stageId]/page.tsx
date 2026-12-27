import { notFound } from 'next/navigation';
import { PlayClient } from '@/components/PlayClient';
import { findStage } from '@/lib/game/stages';
import { resolveLlmConfig } from '@/lib/llm/providers';

export const dynamic = 'force-dynamic';

export default async function PlayPage({ params }: { params: Promise<{ stageId: string }> }) {
  const { stageId } = await params;
  if (!findStage(stageId)) notFound();
  return <PlayClient key={stageId} stageId={stageId} mode={resolveLlmConfig(process.env) ? 'ai' : 'mock'} />;
}
