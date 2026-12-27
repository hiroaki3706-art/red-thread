import { turnRequestSchema } from '@/lib/game/schema';
import { judgeTurn } from '@/lib/llm/judge';
import { handleLlmRequest } from '@/lib/server/api';
import { closeTurn, openTurn, sealKey } from '@/lib/server/session';

export function POST(request: Request) {
  return handleLlmRequest(request, turnRequestSchema, async (config, body) => {
    const key = sealKey(config);
    return closeTurn(key, body, await judgeTurn(config, openTurn(key, body)));
  });
}
