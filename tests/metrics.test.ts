import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_EVENTS,
  ALLOWED_ORIGIN,
  createCollectorServer,
  validateEvent,
} from '../collector/server.mjs';
import { buildPayload, sendMetric, type GameId, type MetricEvent } from '../src/metrics';

describe('client metrics (sendBeacon)', () => {
  it('does nothing when endpoint URL is unset or blank', () => {
    const beacon = vi.fn(() => true);
    expect(sendMetric(undefined, 'ghost', 'visit', undefined, beacon)).toBe(false);
    expect(sendMetric('', 'ghost', 'visit', undefined, beacon)).toBe(false);
    expect(sendMetric('   ', 'ghost', 'visit', undefined, beacon)).toBe(false);
    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends anonymous JSON string via sendBeacon when URL is set', () => {
    const beacon = vi.fn(() => true);
    const ok = sendMetric('https://metrics.example/event', 'ghost', 'demo_clear', 'ch-4', beacon);
    expect(ok).toBe(true);
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(beacon).toHaveBeenCalledWith(
      'https://metrics.example/event',
      '{"game":"ghost","event":"demo_clear","stage":"ch-4"}',
    );
  });

  it('rejects disallowed events, games, or invalid stage strings', () => {
    const beacon = vi.fn(() => true);
    expect(buildPayload('ghost', 'unknown' as MetricEvent)).toBeNull();
    expect(buildPayload('other' as GameId, 'visit')).toBeNull();
    expect(buildPayload('ghost', 'start', 'user@example.com')).toBeNull();
    expect(buildPayload('ghost', 'start', 'a'.repeat(25))).toBeNull();
    expect(sendMetric('https://metrics.example/event', 'ghost', 'start', 'bad stage!', beacon)).toBe(false);
    expect(beacon).not.toHaveBeenCalled();
  });

  it('never throws when sendBeacon fails', () => {
    const broken = vi.fn(() => {
      throw new Error('blocked');
    });
    expect(sendMetric('https://metrics.example/event', 'night-shift', 'buy_click', undefined, broken)).toBe(false);
  });
});

interface StartedServer {
  baseUrl: string;
  port: number;
  logDir: string;
  close: () => Promise<void>;
}

const cleanups: (() => Promise<void>)[] = [];

async function startCollector(opts: { maxBodyBytes?: number; maxLogBytes?: number; maxLogFiles?: number; now?: () => Date } = {}): Promise<StartedServer> {
  const logDir = await mkdtemp(path.join(os.tmpdir(), 'collector-test-'));
  const { server, writer } = createCollectorServer({ logDir, ...opts });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const close = async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await writer.flush();
    await rm(logDir, { recursive: true, force: true });
  };
  cleanups.push(close);
  return { baseUrl: `http://127.0.0.1:${port}`, port, logDir, close };
}

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    if (fn) await fn();
  }
});

describe('collector server', () => {
  it('validates event allowlist and rejects extra keys', () => {
    expect(Array.from(ALLOWED_EVENTS).sort()).toEqual([
      'buy_click',
      'chapter_clear',
      'demo_clear',
      'night_clear',
      'start',
      'visit',
    ]);
    expect(validateEvent({ game: 'ghost', event: 'visit' })).toEqual({ game: 'ghost', event: 'visit' });
    expect(validateEvent({ game: 'ghost', event: 'visit', ip: '1.2.3.4' })).toBeNull();
    expect(validateEvent({ game: 'ghost', event: 'custom_event' })).toBeNull();
    expect(validateEvent({ game: 'ghost', event: 'start', stage: 'ch-1' })).toEqual({
      game: 'ghost',
      event: 'start',
      stage: 'ch-1',
    });
    expect(validateEvent(['ghost', 'visit'])).toBeNull();
  });

  it('serves health check and enforces strict CORS origin', async () => {
    const s = await startCollector();

    const health = await fetch(`${s.baseUrl}/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const preflightOk = await fetch(`${s.baseUrl}/event`, {
      method: 'OPTIONS',
      headers: { Origin: ALLOWED_ORIGIN },
    });
    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);
    expect(preflightOk.headers.get('vary')).toBe('Origin');

    const preflightBad = await fetch(`${s.baseUrl}/event`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    });
    expect(preflightBad.status).toBe(403);
    expect(preflightBad.headers.get('access-control-allow-origin')).toBeNull();

    const postBadOrigin = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173', 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ game: 'ghost', event: 'visit' }),
    });
    expect(postBadOrigin.status).toBe(403);
    expect(postBadOrigin.headers.get('access-control-allow-origin')).toBeNull();

    const postNoOrigin = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ game: 'ghost', event: 'visit' }),
    });
    expect(postNoOrigin.status).toBe(403);
    expect(await readdir(s.logDir)).toEqual([]);
  });

  it('accepts sendBeacon text/plain payload and stores zero PII or headers', async () => {
    const fixed = new Date('2026-12-29T12:34:56.789Z');
    const s = await startCollector({ now: () => fixed });

    const res = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: {
        Origin: ALLOWED_ORIGIN,
        'Content-Type': 'text/plain;charset=UTF-8',
        'User-Agent': 'SecretBrowser/9.9',
        'X-Forwarded-For': '203.0.113.42',
        Cookie: 'sid=secret-cookie',
        Referer: 'https://hiroaki3706-art.github.io/red-thread/ghost/?token=abc',
      },
      body: JSON.stringify({ game: 'ghost', event: 'buy_click' }),
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);

    const content = await readFile(path.join(s.logDir, 'events.ndjson'), 'utf8');
    expect(content).toBe('{"t":"2026-12-29T12:34:56Z","game":"ghost","event":"buy_click"}\n');
    expect(content).not.toContain('SecretBrowser');
    expect(content).not.toContain('203.0.113.42');
    expect(content).not.toContain('secret-cookie');
    expect(content).not.toContain('token=abc');
    expect(content).not.toContain('127.0.0.1');
  });

  it('rejects disallowed events, unknown fields, malformed JSON, and oversized bodies', async () => {
    const s = await startCollector({ maxBodyBytes: 120 });

    const badEvent = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ game: 'ghost', event: 'delete_all' }),
    });
    expect(badEvent.status).toBe(400);

    const extraKey = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: 'ghost', event: 'visit', uid: '123' }),
    });
    expect(extraKey.status).toBe(400);

    const badJson = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
      body: '{not-json',
    });
    expect(badJson.status).toBe(400);

    const tooLarge = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
      body: JSON.stringify({ game: 'ghost', event: 'visit', stage: 'a'.repeat(200) }),
    });
    expect(tooLarge.status).toBe(413);

    // Chunked request without Content-Length exceeding limit must also return 413
    const chunkedStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: s.port,
          path: '/event',
          method: 'POST',
          headers: {
            Origin: ALLOWED_ORIGIN,
            'Content-Type': 'text/plain',
            'Transfer-Encoding': 'chunked',
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.write('{"game":"ghost","event":"visit","pad":"');
      req.write('x'.repeat(200));
      req.end('"}');
    });
    expect(chunkedStatus).toBe(413);
    expect(await readdir(s.logDir)).toEqual([]);
  });

  it('rotates logs by size and keeps at most maxLogFiles archives', async () => {
    const fixed = new Date('2026-12-29T12:00:00Z');
    const s = await startCollector({ maxLogBytes: 150, maxLogFiles: 2, now: () => fixed });

    for (let i = 1; i <= 8; i += 1) {
      const res = await fetch(`${s.baseUrl}/event`, {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ game: 'night-shift', event: 'night_clear', stage: `night-${i}` }),
      });
      expect(res.status).toBe(204);
    }

    const files = (await readdir(s.logDir)).sort();
    expect(files).toEqual(['events.1.ndjson', 'events.2.ndjson', 'events.ndjson']);

    // Every file contains valid NDJSON lines and none exceed maxLogBytes
    for (const name of files) {
      const text = await readFile(path.join(s.logDir, name), 'utf8');
      expect(Buffer.byteLength(text, 'utf8')).toBeLessThanOrEqual(150);
      const lines = text.trim().split('\n');
      expect(lines.length).toBeGreaterThanOrEqual(1);
      for (const line of lines) {
        const row = JSON.parse(line) as { game: string; event: string; stage: string };
        expect(row.game).toBe('night-shift');
        expect(row.event).toBe('night_clear');
      }
    }
  });

  it('rotates log when UTC date advances', async () => {
    let current = new Date('2026-12-29T23:59:59Z');
    const s = await startCollector({ maxLogBytes: 1024 * 1024, maxLogFiles: 2, now: () => current });

    const r1 = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
      body: JSON.stringify({ game: 'ghost', event: 'visit' }),
    });
    expect(r1.status).toBe(204);

    // Advance clock to next UTC day
    current = new Date('2026-12-30T00:00:01Z');
    const r2 = await fetch(`${s.baseUrl}/event`, {
      method: 'POST',
      headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
      body: JSON.stringify({ game: 'ghost', event: 'start', stage: 'ch-1' }),
    });
    expect(r2.status).toBe(204);

    const files = (await readdir(s.logDir)).sort();
    expect(files).toEqual(['events.1.ndjson', 'events.ndjson']);
    expect(await readFile(path.join(s.logDir, 'events.ndjson'), 'utf8')).toContain('"2026-12-30T00:00:01Z"');
    expect(await readFile(path.join(s.logDir, 'events.1.ndjson'), 'utf8')).toContain('"2026-12-29T23:59:59Z"');
  });
});
