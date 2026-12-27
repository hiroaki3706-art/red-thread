import { turnRequestSchema } from '@/lib/game/schema';
import { judgeTurn } from '@/lib/llm/judge';
import { handleLlmRequest } from '@/lib/server/api';

export function POST(request: Request) {
  return handleLlmRequest(request, turnRequestSchema, judgeTurn);
}
