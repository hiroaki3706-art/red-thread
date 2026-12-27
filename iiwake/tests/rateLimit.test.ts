import { describe, expect, it } from 'vitest';
import { createWindowLimiter, dailyLimit, LIMITS } from '../src/lib/server/rateLimit';

describe('回数制限', () => {
  it('上限を超えた分を断り、時間が過ぎれば解除する', () => {
    const allow = createWindowLimiter(1000, 2);
    expect([allow('a', 0), allow('a', 1), allow('a', 2)]).toEqual([true, true, false]);
    expect(allow('b', 2)).toBe(true);
    expect(allow('a', 1000)).toBe(true);
  });

  it('1日の上限は、正しい整数だけを受け付ける', () => {
    expect(dailyLimit('5')).toBe(5);
    for (const raw of [undefined, '', '0', '-1', 'abc']) expect(dailyLimit(raw)).toBe(LIMITS.aiPerDay);
  });
});
