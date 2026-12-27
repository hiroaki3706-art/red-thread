import { DAILY_NIGHT, ENDLESS_NIGHT, NIGHTS, REVOLT_NIGHT } from '../data';
import { loadMeta } from '../storage';
import type { AnomalyWin, Hazard, Mode, NightDef, ToolId, UpgradeId } from '../types';

export interface GameState {
  mode: Mode;
  night: number;
  upgrades: UpgradeId[];
  score: number;
  watcherKills: number;
  watcherSeen: number;
  dailyKey: string;
  maxRam: number;
  ram: number;
  cpu: number;
  elapsed: number;
  spawnTimer: number;
  bossTimer: number;
  heartTimer: number;
  firewallTimer: number;
  safeModeUsed: boolean;
  bossSpawned: boolean;
  messagesShown: number;
  eventsFired: number;
  blackout: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  mistakes: number;
  shredded: number;
  targeting: ToolId | null;
  hazard: Hazard | null;
  warned: Hazard | null;
  cooldowns: Record<ToolId, number>;
  windows: AnomalyWin[];
  /** 出現する怪異を決める乱数。本日のシフトでは日付で固定する */
  random: () => number;
}

export const emptyCooldowns = (): Record<ToolId, number> => ({ kill: 0, freeze: 0, firewall: 0, purge: 0, scan: 0 });

export const meta = loadMeta();

export const game: GameState = {
  mode: 'campaign', night: 1, upgrades: [], score: 0, watcherKills: 0, watcherSeen: 0, dailyKey: '',
  maxRam: 100, ram: 100, cpu: 70, elapsed: 0, spawnTimer: 1, bossTimer: 0, heartTimer: 0, firewallTimer: 0,
  safeModeUsed: false, bossSpawned: false, messagesShown: 0, eventsFired: 0, blackout: 0, combo: 0, comboTimer: 0, maxCombo: 0,
  mistakes: 0, shredded: 0, targeting: null, hazard: null, warned: null, cooldowns: emptyCooldowns(), windows: [], random: Math.random,
};

export function currentNight(): NightDef {
  if (game.mode === 'endless') return ENDLESS_NIGHT;
  if (game.mode === 'daily') return DAILY_NIGHT;
  if (game.mode === 'revolt') return REVOLT_NIGHT;
  return NIGHTS[game.night - 1];
}

export const has = (id: UpgradeId): boolean => game.upgrades.includes(id);
