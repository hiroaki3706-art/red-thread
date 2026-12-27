import type { ResultRequest, TurnRequest } from '@/lib/game/schema';
import type { ResultSummary, SealedJudgement } from '@/lib/game/types';

const OFFLINE_MESSAGE = 'サーバーにつながりませんでした。通信環境を確かめて、もう一度送ってください。';

async function post<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(OFFLINE_MESSAGE);
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? OFFLINE_MESSAGE);
  return data;
}

export const requestTurn = (body: TurnRequest) => post<SealedJudgement>('/api/turn', body);
export const requestResult = (body: ResultRequest) => post<ResultSummary>('/api/result', body);
