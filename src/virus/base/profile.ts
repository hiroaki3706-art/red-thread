// マイPC：コイン、トロフィー、セキュリティ対策、作った問題。
import {
  MAX_DEFENSE, NO_DEFENSE, asDefense, autoDetectSeconds, blockSeconds, bruteSeconds, encryptSeconds, mailSeconds, scanSeconds,
  type Defense, type DefenseId,
} from '../heist/engine';

interface Upgrade { icon: string; name: string; about: string; effect: (level: number) => string }
const at = (id: DefenseId, level: number): Defense => ({ ...NO_DEFENSE, [id]: level });

export const UPGRADES: Record<DefenseId, Upgrade> = {
  filter: { icon: '📧', name: '迷惑メールフィルター', about: '偽メールの添付は、開かれる前に確認が入る', effect: (l) => `開かれるまで ${mailSeconds(at('filter', l))}秒${l >= 2 ? '・外部の送信元に警告' : ''}` },
  auth: { icon: '🔑', name: '多要素認証', about: 'パスワードだけでは入れなくする', effect: (l) => `総当たりに ${bruteSeconds(at('auth', l))}秒かかる` },
  antivirus: { icon: '🛡', name: 'ウイルス対策ソフト', about: '怪しいプロセスを見張る', effect: (l) => `スキャン ${scanSeconds(at('antivirus', l))}秒${l ? `・${autoDetectSeconds(at('antivirus', l))}秒で自動検出` : ''}` },
  firewall: { icon: '🧱', name: 'ファイアウォール', about: '外への通信を制限する', effect: (l) => `遮断の間隔 ${blockSeconds(at('firewall', l))}秒・持ち出し速度 -${l * 10}%` },
  encryption: { icon: '🔒', name: 'ファイル暗号化', about: '盗まれても読めなくする', effect: (l) => `暗号化 ${encryptSeconds(at('encryption', l))}秒${l >= MAX_DEFENSE ? '・パスワード一覧は最初から保護' : ''}` },
};
export const MAX_LEVEL = MAX_DEFENSE;
const COSTS = [100, 250, 500];
export const upgradeCost = (level: number): number | null => (level < MAX_LEVEL ? COSTS[level] : null);

/** 守りの固さを100点満点で表す */
export const securityScore = (levels: Defense): number =>
  Math.round(25 + (Object.values(levels).reduce((sum, l) => sum + l, 0) / (MAX_LEVEL * Object.keys(levels).length)) * 75);

export interface Work { code: string; title: string }

export interface Profile {
  coins: number;
  trophies: number;
  levels: Defense;
  works: Work[];
  /** 解いた投稿問題。同じ問題で何度もコインは出ない */
  solved: string[];
}

const KEY = 'virus-profile';
const WORKS_MAX = 20;

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** 以前の設備（攻撃ツール・冷却ファン・ファイアウォール）を、今の対策に引き継ぐ */
function migrate(raw: Record<string, unknown>): { levels: Defense; refund: number } {
  const old = { power: count(raw.power), cooling: count(raw.cooling), wall: count(raw.wall) };
  const levels = asDefense({ ...raw, encryption: raw.encryption ?? old.cooling, firewall: raw.firewall ?? old.wall });
  // 攻撃ツールは廃止したので、使ったコインを返す
  const refund = COSTS.slice(0, Math.min(MAX_LEVEL, old.power)).reduce((sum, c) => sum + c, 0);
  return { levels, refund };
}

export function normalize(raw: Partial<Profile>): Profile {
  const { levels, refund } = migrate((raw.levels ?? {}) as Record<string, unknown>);
  return {
    coins: count(raw.coins) + refund, trophies: count(raw.trophies),
    levels,
    works: Array.isArray(raw.works) ? raw.works.filter((w) => typeof w?.code === 'string' && typeof w?.title === 'string') : [],
    solved: Array.isArray(raw.solved) ? raw.solved.filter((s) => typeof s === 'string') : [],
  };
}

export function loadProfile(): Profile {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>);
  } catch {
    return normalize({});
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch (error) {
    console.warn('Could not save the profile', error);
  }
}

export function buy(profile: Profile, id: DefenseId): Profile {
  const cost = upgradeCost(profile.levels[id]);
  if (cost === null || profile.coins < cost) return profile;
  return { ...profile, coins: profile.coins - cost, levels: { ...profile.levels, [id]: profile.levels[id] + 1 } };
}

export const reward = (profile: Profile, coins: number, trophies = 0): Profile =>
  ({ ...profile, coins: profile.coins + coins, trophies: Math.max(0, profile.trophies + trophies) });

export const addWork = (profile: Profile, work: Work): Profile =>
  ({ ...profile, works: [work, ...profile.works.filter((w) => w.code !== work.code)].slice(0, WORKS_MAX) });

const RANKS: [number, string][] = [[600, '👑 伝説の管理者'], [300, '💎 主任エンジニア'], [150, '🥇 熟練の保守員'], [60, '🥈 見習い保守員'], [0, '🥉 新人']];
export const rankName = (trophies: number): string => (RANKS.find(([min]) => trophies >= min) as [number, string])[1];
