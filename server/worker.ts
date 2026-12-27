// 対人戦のサーバー(Cloudflare Workers + D1)。
// 端末から受け取るのは「操作」だけで、戦闘の結果・コイン・トロフィーはここで計算し直す。
import { resultOf, simulate, type Action } from '../src/fortress/game/battle';
import { challengeWeek } from '../src/fortress/game/challenge';
import { makeName } from '../src/fortress/game/league';
import { npcLayout, npcPlayer } from '../src/fortress/game/npc';
import { seasonOf } from '../src/fortress/game/ranked';
import { raidTerms } from '../src/fortress/game/terms';
import {
  apply, isActions, isCommand, lootOf, newPlayer, outcomeOf, refresh, settleAttacker, settleDefender, targetOf,
  type Mode, type Outcome, type Player, type Target,
} from '../src/fortress/game/rules';
import type { DefenseRecord, Raid, Rank } from '../src/fortress/net/backend';

/** 使っている D1 の機能だけを書いた型 */
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Env { DB: { prepare(sql: string): Statement }; ALLOWED_ORIGIN?: string }

const MAX_BODY = 16_000;
const SIGNUPS_PER_DAY = 20;
const DAY = 86_400_000;
const RECORD_KEEP_DAYS = 14;
const RANKING_SIZE = 50;
const DEFENSE_LOG = 10;
const WRITE_RETRIES = 5;

class Failure extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

interface Row { id: string; secret_hash: string; version: number; data: string; offers: string }
interface RaidRow { id: string; attacker: string; defender: string | null; done: number; snapshot: string; outcome: string | null }

const hash = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
const randomId = () => crypto.randomUUID().replace(/-/g, '');

const findPlayer = (env: Env, id: string) => env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(id).first<Row>();

/** 同時に書き換えが起きたら読み直してやり直す(コインの二重使いを防ぐ) */
async function update<T>(env: Env, id: string, change: (p: Player) => { player: Player; value: T }, raided = 0): Promise<T> {
  for (let i = 0; i < WRITE_RETRIES; i++) {
    const row = await findPlayer(env, id);
    if (!row) throw new Failure(404, 'プレイヤーが見つかりません。ページを読み込み直してください。');
    const { player, value } = change(refresh(JSON.parse(row.data) as Player, Date.now()));
    const done = await env.DB.prepare('UPDATE players SET data = ?, trophies = ?, rating = ?, season = ?, ranked = ?, shield_until = ?, raids = raids + ?, version = version + 1 WHERE id = ? AND version = ?')
      .bind(JSON.stringify(player), player.trophies, player.rating, player.season, player.rankedPlayed, player.shieldUntil, raided, id, row.version).run();
    if (done.meta.changes) return value;
  }
  throw new Failure(409, '混み合っています。もう一度お試しください。');
}

async function signUp(env: Env, id: string, secretHash: string, ip: string, now: number): Promise<Row> {
  const key = await hash(`${ip}:${Math.floor(now / DAY)}`);
  const count = await env.DB.prepare('INSERT INTO signups (key, count) VALUES (?, 1) ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count')
    .bind(key).first<{ count: number }>();
  if ((count?.count ?? 0) > SIGNUPS_PER_DAY) throw new Failure(429, '今日は新しいアカウントを作れません。明日もう一度お試しください。');
  const player = newPlayer(id, makeName(Math.random), now);
  await env.DB.prepare('INSERT OR IGNORE INTO players (id, secret_hash, data) VALUES (?, ?, ?)').bind(id, secretHash, JSON.stringify(player)).run();
  const row = await findPlayer(env, id);
  if (!row || row.secret_hash !== secretHash) throw new Failure(401, '本人確認に失敗しました。');
  return row;
}

async function authenticate(env: Env, request: Request, now: number): Promise<Row> {
  const match = /^Bearer ([0-9a-f]{24})\.([0-9a-f]{48})$/.exec(request.headers.get('authorization') ?? '');
  if (!match) throw new Failure(401, '本人確認の情報がありません。ページを読み込み直してください。');
  const [, id, secret] = match;
  const secretHash = await hash(secret);
  const row = await findPlayer(env, id);
  if (!row) return signUp(env, id, secretHash, request.headers.get('cf-connecting-ip') ?? 'local', now);
  if (row.secret_hash !== secretHash) throw new Failure(401, '本人確認に失敗しました。');
  return row;
}

/** 通常戦は評価、ランク戦はレートが近い人から選び、足りない分はCPUで埋める */
async function findTargets(env: Env, me: Player, mode: Mode, now: number): Promise<Target[]> {
  const column = mode === 'ranked' ? 'rating' : 'trophies';
  const guard = mode === 'ranked' ? 0 : now;
  const near = await env.DB.prepare(
    `SELECT data FROM (SELECT data FROM players WHERE id != ? AND (? = 0 OR shield_until < ?) ORDER BY ABS(${column} - ?) LIMIT 20) ORDER BY RANDOM() LIMIT 3`,
  ).bind(me.id, guard, guard, me[column]).all<{ data: string }>();
  const targets = near.results.map((r) => targetOf(refresh(JSON.parse(r.data) as Player, now), mode));
  for (let i = targets.length; i < 3; i++) {
    const seed = Math.floor(Math.random() * 1e9);
    const gap = [-60, 0, 70][i];
    const foe = npcPlayer(seed, Math.max(0, me.trophies + gap), now);
    targets.push(targetOf(mode === 'ranked' ? { ...foe, rating: Math.max(800, me.rating + gap), layout: npcLayout(seed) } : foe, mode, true));
  }
  await env.DB.prepare('UPDATE players SET offers = ? WHERE id = ?').bind(JSON.stringify(targets), me.id).run();
  return targets;
}

/** 攻撃を1回だけ確定させる。同じ攻撃が二度届いても、二重には反映しない */
async function settle(env: Env, raid: RaidRow, actions: Action[], now: number): Promise<Outcome> {
  const snap = JSON.parse(raid.snapshot) as Raid & { attacker: Player };
  const battle = simulate(snap.target.defense, snap.tools, actions, snap.seed, snap);
  const outcome = outcomeOf(resultOf(battle), snap.target.mode, snap.target, snap.attacker);
  const record: DefenseRecord = {
    id: raid.id, at: now, attacker: snap.attacker.name, defense: snap.target.defense, tools: snap.tools, actions, seed: snap.seed, grade: snap.grade, level: snap.level, outcome,
  };
  const claim = await env.DB.prepare('UPDATE raids SET done = 1, outcome = ?, record = ? WHERE id = ? AND done = 0')
    .bind(JSON.stringify(outcome), raid.defender ? JSON.stringify(record) : null, raid.id).run();
  if (!claim.meta.changes) {
    const stored = await env.DB.prepare('SELECT outcome FROM raids WHERE id = ?').bind(raid.id).first<{ outcome: string }>();
    return JSON.parse(stored?.outcome ?? 'null') as Outcome;
  }
  await update(env, raid.attacker, (p) => ({ player: settleAttacker(p, outcome, now), value: null }), 1);
  if (raid.defender) await update(env, raid.defender, (p) => ({ player: settleDefender(p, outcome, now), value: null }));
  return outcome;
}

async function startRaid(env: Env, row: Row, targetId: string, now: number): Promise<Raid> {
  // 途中でやめた攻撃は失敗として数える(負けそうな戦いを無かったことにできないように)
  const open = await env.DB.prepare('SELECT * FROM raids WHERE attacker = ? AND done = 0').bind(row.id).all<RaidRow>();
  for (const raid of open.results) await settle(env, raid, [], now);

  const offered = (JSON.parse(row.offers) as Target[]).find((t) => t.id === targetId);
  if (!offered) throw new Failure(404, '相手が見つかりません。「別の相手」を押してください。');
  let target = offered;
  if (!offered.cpu) {
    const other = await findPlayer(env, offered.id);
    const player = other && (JSON.parse(other.data) as Player);
    const ranked = offered.mode === 'ranked';
    if (!player || (!ranked && player.shieldUntil > now)) throw new Failure(409, '相手は今、守られています。「別の相手」を押してください。');
    const current = refresh(player, now);
    target = { ...offered, defense: ranked ? current.layout : current.defense, loot: ranked ? 0 : lootOf(current), rating: current.rating };
  }
  const fresh = await findPlayer(env, row.id);
  const me = refresh(JSON.parse(fresh?.data ?? row.data) as Player, now);
  const raid: Raid = { id: randomId(), target, seed: crypto.getRandomValues(new Uint32Array(1))[0], ...raidTerms(me, target.mode) };
  await env.DB.prepare('INSERT INTO raids (id, attacker, defender, created, snapshot) VALUES (?, ?, ?, ?, ?)')
    .bind(raid.id, row.id, target.cpu ? null : target.id, now, JSON.stringify({ ...raid, attacker: me })).run();
  await env.DB.prepare('UPDATE players SET offers = ? WHERE id = ?').bind('[]', row.id).run();
  await env.DB.prepare('DELETE FROM raids WHERE done = 1 AND attacker = ? AND created < ?').bind(row.id, now - RECORD_KEEP_DAYS * DAY).run();
  return raid;
}

/** 今シーズンのランク戦を1回以上戦った人の順位 */
async function ranking(env: Env, me: Player, now: number): Promise<Rank[]> {
  const season = seasonOf(now);
  const top = await env.DB.prepare('SELECT id, data FROM players WHERE ranked > 0 AND season = ? ORDER BY rating DESC, id LIMIT ?')
    .bind(season, RANKING_SIZE).all<{ id: string; data: string }>();
  const list = top.results.map((r, i) => {
    const p = JSON.parse(r.data) as Player;
    return { place: i + 1, name: p.name, rating: p.rating, me: r.id === me.id };
  });
  if (list.some((r) => r.me) || !me.rankedPlayed) return list;
  const above = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE ranked > 0 AND season = ? AND rating > ?').bind(season, me.rating).first<{ n: number }>();
  return [...list, { place: (above?.n ?? 0) + 1, name: me.name, rating: me.rating, me: true }];
}

/** 今週の標的の順位。点は /command で操作列から計算し直したもの */
async function challengeRanking(env: Env, me: Player, now: number): Promise<Rank[]> {
  const week = challengeWeek(now);
  const played = "json_extract(data, '$.challenge.week') = ? AND json_extract(data, '$.challenge.best')";
  const top = await env.DB.prepare(`SELECT id, data FROM players WHERE ${played} > 0 ORDER BY json_extract(data, '$.challenge.best') DESC, id LIMIT ?`)
    .bind(week, RANKING_SIZE).all<{ id: string; data: string }>();
  const list = top.results.map((r, i) => {
    const p = JSON.parse(r.data) as Player;
    return { place: i + 1, name: p.name, rating: p.challenge.best, me: r.id === me.id };
  });
  if (list.some((r) => r.me) || !me.challenge.best) return list;
  const above = await env.DB.prepare(`SELECT COUNT(*) AS n FROM players WHERE ${played} > ?`).bind(week, me.challenge.best).first<{ n: number }>();
  return [...list, { place: (above?.n ?? 0) + 1, name: me.name, rating: me.challenge.best, me: true }];
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Failure(413, '送られた内容が大きすぎます。');
  try {
    const value = JSON.parse(text) as unknown;
    if (typeof value === 'object' && value !== null) return value as Record<string, unknown>;
  } catch {
    // 下でまとめて断る
  }
  throw new Failure(400, '送られた内容を読み取れません。ページを読み込み直してください。');
}

async function route(request: Request, env: Env, now: number): Promise<unknown> {
  const url = new URL(request.url);
  const path = url.pathname;
  const row = await authenticate(env, request, now);
  const me = refresh(JSON.parse(row.data) as Player, now);
  switch (`${request.method} ${path}`) {
    case 'GET /me': return me;
    case 'GET /targets': return findTargets(env, me, url.searchParams.get('mode') === 'ranked' ? 'ranked' : 'casual', now);
    case 'GET /ranking': return ranking(env, me, now);
    case 'GET /challenge': return challengeRanking(env, me, now);
    case 'GET /defenses': {
      const list = await env.DB.prepare('SELECT record FROM raids WHERE defender = ? AND done = 1 ORDER BY created DESC LIMIT ?')
        .bind(row.id, DEFENSE_LOG).all<{ record: string }>();
      return list.results.map((r) => JSON.parse(r.record) as DefenseRecord);
    }
    case 'POST /command': {
      const body = await readBody(request);
      if (!isCommand(body)) throw new Failure(400, 'その操作はできません。');
      return update(env, row.id, (p) => {
        const result = apply(p, body, now);
        return { player: result.player, value: result };
      });
    }
    case 'POST /raid/start': {
      const body = await readBody(request);
      return startRaid(env, row, String(body.targetId), now);
    }
    case 'POST /raid/finish': {
      const body = await readBody(request);
      if (!isActions(body.actions)) throw new Failure(400, '攻撃の記録が正しくありません。');
      const raid = await env.DB.prepare('SELECT * FROM raids WHERE id = ? AND attacker = ?').bind(String(body.raidId), row.id).first<RaidRow>();
      if (!raid) throw new Failure(404, 'この攻撃は見つかりません。');
      const outcome = raid.done ? (JSON.parse(raid.outcome ?? 'null') as Outcome) : await settle(env, raid, body.actions, now);
      const fresh = await findPlayer(env, row.id);
      return { player: JSON.parse(fresh?.data ?? row.data) as Player, outcome };
    }
    default: throw new Failure(404, 'その機能はありません。');
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = {
      'access-control-allow-origin': env.ALLOWED_ORIGIN ?? '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'cache-control': 'no-store',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      return Response.json(await route(request, env, Date.now()), { headers });
    } catch (error) {
      if (error instanceof Failure) return Response.json({ message: error.message }, { status: error.status, headers });
      console.error(error);
      return Response.json({ message: 'サーバーでエラーが起きました。少し待ってからお試しください。' }, { status: 500, headers });
    }
  },
};
