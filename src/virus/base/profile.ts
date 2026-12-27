// マイPC：コイン、トロフィー、設備、作った問題。
export type UpgradeId = 'power' | 'cooling' | 'wall';
export const UPGRADES: Record<UpgradeId, { icon: string; name: string; effect: (level: number) => string }> = {
  power: { icon: '🧰', name: '攻撃ツール', effect: (l) => `仕掛けるときの予算 ${14 + l * 2}` },
  cooling: { icon: '❄️', name: '冷却ファン', effect: (l) => `解除の制限時間 ${5 + l * 0.5}分` },
  wall: { icon: '🛡', name: 'ファイアウォール', effect: (l) => `遠隔操作を受ける回数 ${3 - Math.min(l, 2)}回${l >= 3 ? '（次に使えるまで2倍）' : ''}` },
};
export const MAX_LEVEL = 3;
const COSTS = [100, 250, 500];
export const upgradeCost = (level: number): number | null => (level < MAX_LEVEL ? COSTS[level] : null);

export interface Work { code: string; title: string }

export interface Profile {
  coins: number;
  trophies: number;
  levels: Record<UpgradeId, number>;
  works: Work[];
  /** 解いた投稿問題。同じ問題で何度もコインは出ない */
  solved: string[];
}

const KEY = 'virus-profile';
const WORKS_MAX = 20;

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function normalize(raw: Partial<Profile>): Profile {
  const level = (id: UpgradeId) => Math.min(MAX_LEVEL, count(raw.levels?.[id]));
  return {
    coins: count(raw.coins), trophies: count(raw.trophies),
    levels: { power: level('power'), cooling: level('cooling'), wall: level('wall') },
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

export function buy(profile: Profile, id: UpgradeId): Profile {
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
