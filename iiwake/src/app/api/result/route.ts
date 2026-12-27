import { resultRequestSchema } from '@/lib/game/schema';
import { summarize } from '@/lib/llm/judge';
import { handleLlmRequest } from '@/lib/server/api';
import { openResult, sealKey } from '@/lib/server/session';

export function POST(request: Request) {
  return handleLlmRequest(request, resultRequestSchema, (config, body) =>
    summarize(config, openResult(sealKey(config), body)),
  );
}
