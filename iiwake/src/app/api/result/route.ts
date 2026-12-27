import { resultRequestSchema } from '@/lib/game/schema';
import { summarize } from '@/lib/llm/judge';
import { handleLlmRequest } from '@/lib/server/api';

export function POST(request: Request) {
  return handleLlmRequest(request, resultRequestSchema, summarize);
}
