// 匿名の集計イベントだけを sendBeacon で送る。個人情報・識別子は含めない。
// ビルド時変数 VITE_METRICS_URL が未設定なら何もしない。

export type GameId = 'night-shift' | 'ghost' | 'virus' | 'fortress';
export type MetricEvent =
  | 'visit'
  | 'start'
  | 'chapter_clear'
  | 'night_clear'
  | 'demo_clear'
  | 'buy_click';

export const ALLOWED_GAMES: ReadonlySet<GameId> = new Set([
  'night-shift',
  'ghost',
  'virus',
  'fortress',
]);

export const ALLOWED_EVENTS: ReadonlySet<MetricEvent> = new Set([
  'visit',
  'start',
  'chapter_clear',
  'night_clear',
  'demo_clear',
  'buy_click',
]);

const STAGE_RE = /^[a-z0-9_-]{1,24}$/;
const METRICS_URL: string = import.meta.env.VITE_METRICS_URL ?? '';

type BeaconFn = (url: string, data?: BodyInit | null) => boolean;

/** 許可リストを満たす匿名ペイロード JSON を返す */
export function buildPayload(game: GameId, event: MetricEvent, stage?: string): string | null {
  if (!ALLOWED_GAMES.has(game) || !ALLOWED_EVENTS.has(event)) return null;
  if (stage !== undefined) {
    if (!STAGE_RE.test(stage)) return null;
    return JSON.stringify({ game, event, stage });
  }
  return JSON.stringify({ game, event });
}

export function sendMetric(
  url: string | undefined,
  game: GameId,
  event: MetricEvent,
  stage?: string,
  beacon?: BeaconFn,
): boolean {
  const endpoint = url?.trim();
  if (!endpoint) return false;
  const payload = buildPayload(game, event, stage);
  if (!payload) return false;
  const send: BeaconFn | null =
    beacon ??
    (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function'
      ? navigator.sendBeacon.bind(navigator)
      : null);
  if (!send) return false;
  try {
    return Boolean(send(endpoint, payload));
  } catch {
    return false;
  }
}

export function track(game: GameId, event: MetricEvent, stage?: string): boolean {
  return sendMetric(METRICS_URL, game, event, stage);
}
