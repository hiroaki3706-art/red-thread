// 協力と対戦の決まりごと。通信にも画面にも依存しない。
import type { Stage, State } from '../types';

export type MatchKind = 'coop' | 'versus';
/** 協力では、調べる人と操作する人に分かれる */
export type Role = 'analyst' | 'operator';

export const ROLE_NAMES: Record<Role, string> = { analyst: '🔎 調査担当', operator: '🛠 操作担当' };
export const otherRole = (role: Role): Role => (role === 'analyst' ? 'operator' : 'analyst');

/** 端末の状態を変える操作。協力では二人の端末に同じ順で適用する */
export const DEVICE_ACTIONS = ['kill', 'suspend', 'resume', 'delete', 'repair', 'startup', 'network', 'reboot', 'restart'] as const;
export type DeviceAction = (typeof DEVICE_ACTIONS)[number];
export const isDeviceAction = (name: string): name is DeviceAction => (DEVICE_ACTIONS as readonly string[]).includes(name);

export type Message =
  | { t: 'start'; kind: MatchKind; seed: number; guestRole: Role | null }
  /** ゲスト → ホスト：この操作をしたい */
  | { t: 'request'; name: DeviceAction; id: string }
  /** ホスト → ゲスト：この順で適用して */
  | { t: 'apply'; name: DeviceAction; id: string }
  | { t: 'mark'; id: string }
  | { t: 'chat'; text: string }
  | { t: 'progress'; done: number; total: number; turns: number; broke: boolean }
  | { t: 'cleared'; ms: number; turns: number };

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
    || (m.t === 'progress' && num(m.done) && num(m.total) && num(m.turns) && typeof m.broke === 'boolean')
    || (m.t === 'cleared' && num(m.ms) && num(m.turns));
  return ok ? (raw as Message) : null;
}

/** 駆除の進み具合。削除した偽物と、修復した本物の数 */
export function progress(stage: Stage, state: State): { done: number; total: number } {
  const targets = stage.files.filter((f) => f.kind === 'malware' || f.kind === 'infected');
  const done = targets.filter((f) => (f.kind === 'malware' ? state.deleted : state.repaired).includes(f.id)).length;
  return { done, total: targets.length };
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
