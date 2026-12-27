import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import worker, { type Env, type Statement } from '../server/worker';
import { createBattle } from '../src/fortress/game/battle';
import { challengeOf } from '../src/fortress/game/challenge';
import { solveFrom } from '../src/fortress/game/solver';

/** D1 の代わりに、手元の SQLite で同じ SQL を動かす */
function database(): Env['DB'] {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('server/schema.sql', 'utf8'));
  const statement = (sql: string, values: SQLInputValue[] = []): Statement => ({
    bind: (...next) => statement(sql, next as SQLInputValue[]),
    first: <T>() => Promise.resolve((db.prepare(sql).get(...values) as T) ?? null),
    all: <T>() => Promise.resolve({ results: db.prepare(sql).all(...values) as T[] }),
    run: () => Promise.resolve({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  });
  return { prepare: (sql) => statement(sql) };
}

let env: Env;
beforeEach(() => { env = { DB: database() }; });

const user = (n: number) => `Bearer ${String(n).padStart(24, '0')}.${String(n).padStart(48, '0')}`;
async function call(who: string, path: string, body?: unknown) {
  const response = await worker.fetch(new Request(`http://test${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { authorization: who }, body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  return { status: response.status, data: await response.json() as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const rush = [{ type: 'phish', host: 'pc', choice: 0 }];

describe('online server', () => {
  it('matches two people, records the defense and ranks the attacker', async () => {
    const defender = (await call(user(1), '/me')).data;
    const targets = (await call(user(2), '/targets')).data;
    expect(targets).toHaveLength(3);
    const human = targets.find((t: { cpu: boolean }) => !t.cpu);
    expect(human.id).toBe(defender.id);
    const raid = (await call(user(2), '/raid/start', { targetId: human.id })).data;
    const first = (await call(user(2), '/raid/finish', { raidId: raid.id, actions: rush })).data;
    const again = (await call(user(2), '/raid/finish', { raidId: raid.id, actions: rush })).data;
    expect(again).toEqual(first);
    const log = (await call(user(1), '/defenses')).data;
    expect(log).toHaveLength(1);
    expect(log[0].outcome).toEqual(first.outcome);
  });

  it('runs ranked matches with equal tools and ranks by rating', async () => {
    await call(user(1), '/me');
    const targets = (await call(user(2), '/targets?mode=ranked')).data;
    const human = targets.find((t: { cpu: boolean }) => !t.cpu);
    expect(human.loot).toBe(0);
    const raid = (await call(user(2), '/raid/start', { targetId: human.id })).data;
    expect(Object.values(raid.tools)).toEqual([2, 2, 2, 2, 2, 2]);
    const done = (await call(user(2), '/raid/finish', { raidId: raid.id, actions: [] })).data;
    expect(done.player.rating).toBeLessThan(1000);
    expect((await call(user(1), '/me')).data.rating).toBeGreaterThan(1000);
    expect((await call(user(2), '/ranking')).data).toEqual([expect.objectContaining({ place: 1, me: true })]);
  });

  it('counts an abandoned raid as a loss', async () => {
    const start = async () => {
      const targets = (await call(user(2), '/targets')).data;
      return call(user(2), '/raid/start', { targetId: targets[0].id });
    };
    const first = (await start()).data;
    await start();
    const late = (await call(user(2), '/raid/finish', { raidId: first.id, actions: rush })).data;
    expect(late.outcome.result.stars).toBe(0);
  });

  it('refuses wrong keys, unknown targets and forged input', async () => {
    await call(user(1), '/me');
    expect((await call(`Bearer ${'1'.padStart(24, '0')}.${'9'.repeat(48)}`, '/me')).status).toBe(401);
    expect((await call('', '/me')).status).toBe(401);
    expect((await call(user(1), '/raid/start', { targetId: 'nobody' })).status).toBe(404);
    expect((await call(user(1), '/command', { type: 'control', control: 'magic' })).status).toBe(400);
    expect((await call(user(1), '/raid/finish', { raidId: 'x', actions: 'all' })).status).toBe(400);
  });

  it('spends coins on the server only', async () => {
    const bought = (await call(user(1), '/command', { type: 'control', control: 'ids' })).data;
    expect(bought.error).toBe('');
    expect((await call(user(1), '/me')).data.coins).toBe(380);
  });
});

describe('weekly target', () => {
  it('recomputes the score on the server and ranks it', async () => {
    const me = (await call(user(1), '/me')).data;
    const week = me.challenge.week;
    const c = challengeOf(week);
    const actions = solveFrom(createBattle(c.defense, c.tools, c.seed, c));
    expect((await call(user(1), '/challenge')).data).toEqual([]);
    const sent = (await call(user(1), '/command', { type: 'challenge', week, actions, best: 999999 })).data;
    expect(sent.error).toBe('');
    await call(user(2), '/me');
    expect((await call(user(2), '/challenge')).data).toEqual([expect.objectContaining({ place: 1, me: false, rating: sent.player.challenge.best })]);
  });
});
