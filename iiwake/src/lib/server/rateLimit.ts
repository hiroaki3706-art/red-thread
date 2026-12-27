const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const LIMITS = {
  perClientPerMinute: 30,
  /** 送信元は偽れるので、全体の回数にも上限を置く */
  allPerMinute: 120,
  aiPerDay: 2000,
} as const;

/** 直近の一定時間の回数を数える。サーバー1台のメモリ内だけで、再起動すると消える */
export function createWindowLimiter(windowMs: number, max: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
    // 断った分は数えない。数えると、連打が続く間ずっと解除されない
    const allowed = recent.length < max;
    if (allowed) recent.push(now);
    hits.set(key, recent);
    return allowed;
  };
}

export const allowClient = createWindowLimiter(MINUTE_MS, LIMITS.perClientPerMinute);
export const allowAll = createWindowLimiter(MINUTE_MS, LIMITS.allPerMinute);

/** 0 や数字でない値は、既定の上限にする */
export const dailyLimit = (raw: string | undefined): number => {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : LIMITS.aiPerDay;
};

export const allowAiCall = createWindowLimiter(DAY_MS, dailyLimit(process.env.LLM_DAILY_LIMIT));
