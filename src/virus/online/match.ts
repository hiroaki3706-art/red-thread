// 協力と対戦の決まりごと。通信にも画面にも依存しない。
import { isPlan, type Plan } from '../duel/plan';
import { isRemoteOp, type RemoteOp } from '../duel/rules';
import { LIVE_NAMES, type LiveName } from '../live/behaviors';

export type MatchKind = 'coop' | 'versus';

/** 協力では、調べる人と操作する人に分かれる */
export type Role = 'analyst' | 'operator';

export const ROLE_NAMES: Record<Role, string> = { analyst: '🔎 調査担当', operator: '🛠 操作担当' };
export const otherRole = (role: Role): Role => (role === 'analyst' ? 'operator' : 'analyst');

/** 端末の状態を変える操作。協力では二人の端末に同じ順で適用する */
export const DEVICE_ACTIONS = ['kill', 'suspend', 'resume', 'delete', 'repair', 'startup', 'network', 'reboot', 'restart'] as const;
export type DeviceAction = (typeof DEVICE_ACTIONS)[number];
export const isDeviceAction = (name: string): name is DeviceAction => (DEVICE_ACTIONS as readonly string[]).includes(name);
const isLive = (name: unknown): name is LiveName => (LIVE_NAMES as readonly unknown[]).includes(name);

export type Message =
  | { t: 'start'; kind: MatchKind; seed: number; guestRole: Role | null }
  /** ゲスト → ホスト：この操作をしたい */
  | { t: 'request'; name: DeviceAction; id: string }
  /** ホスト → ゲスト：この順で適用して */
  | { t: 'apply'; name: DeviceAction; id: string }
  /** ホスト → ゲスト：ウイルスが勝手にしたこと */
  | { t: 'live'; name: LiveName; id: string }
  | { t: 'mark'; id: string }
  | { t: 'chat'; text: string }
  /** 対決：役を交代して次へ */
  | { t: 'swap' }
  /** 対決：仕掛ける側の設計図と、解除する側の制限時間 */
  | { t: 'plan'; plan: Plan }
  | { t: 'limit'; seconds: number }
  /** 対決：遠隔操作の依頼（仕掛けた側 → 解除する側）と、実行された知らせ（逆向き） */
  | { t: 'remote'; op: RemoteOp }
  | { t: 'remoted'; op: RemoteOp }
  /** 対決：解除する側が勝敗を知らせる */
  | { t: 'result'; cleared: boolean; reason: string };

export const CHAT_MAX = 80;

/** 相手から届いた値は信用せず、形を確かめてから使う */
export function parseMessage(raw: unknown): Message | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const str = (v: unknown) => typeof v === 'string' && v.length <= 200;
  const ok = (m.t === 'start' && (m.kind === 'coop' || m.kind === 'versus') && num(m.seed)
      && (m.guestRole === null || m.guestRole === 'analyst' || m.guestRole === 'operator'))
    || ((m.t === 'request' || m.t === 'apply') && str(m.name) && isDeviceAction(m.name as string) && str(m.id))
    || (m.t === 'mark' && str(m.id))
    || (m.t === 'chat' && str(m.text))
    || (m.t === 'live' && isLive(m.name) && str(m.id))
    || m.t === 'swap'
    || (m.t === 'plan' && isPlan(m.plan))
    || (m.t === 'limit' && num(m.seconds))
    || ((m.t === 'remote' || m.t === 'remoted') && isRemoteOp(m.op))
    || (m.t === 'result' && typeof m.cleared === 'boolean' && str(m.reason));
  return ok ? (raw as Message) : null;
}

/** 読み間違えやすい文字を除いた合言葉 */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const makeCode = (random: () => number): string =>
  Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[Math.floor(random() * CODE_CHARS.length)]).join('');
export const normalizeCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

export const formatTime = (ms: number): string => {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};
