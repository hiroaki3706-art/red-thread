/** [日本語, English] */
export type Text = readonly [string, string];

export type AnomalyKind = 'popup' | 'runaway' | 'mimic' | 'leech' | 'watcher' | 'boss' | 'bomb' | 'update';

/** 勤務中に起きる事件 */
export type NightEvent = 'storm' | 'bombs' | 'blackout' | 'update';

export interface AnomalyWin {
  id: string;
  kind: AnomalyKind;
  title: Text;
  body: Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  drainRate: number;
  vx: number;
  vy: number;
  frozenTimer: number;
  revealed: boolean;
  zIndex: number;
  age: number;
  /** 爆弾とアップデートの残り秒数 */
  fuse: number;
  /** 投げられて飛んでいる最中か */
  flying: boolean;
  /** この1投ですでにぶつかった相手 */
  hitIds: string[];
}

export type ToolId = 'kill' | 'freeze' | 'firewall' | 'purge' | 'scan';

export interface ToolDef {
  id: ToolId;
  key: string;
  name: string;
  icon: string;
  cost: number;
  cooldown: number;
  desc: Text;
  targeting: boolean;
}

export type UpgradeId =
  | 'magnet_trash'
  | 'overclock'
  | 'adblocker'
  | 'cryo_freeze'
  | 'chain_kill'
  | 'backup_ram'
  | 'cursor_lock'
  | 'safe_mode'
  | 'long_combo';

export interface UpgradeDef {
  id: UpgradeId;
  name: Text;
  icon: string;
  desc: Text;
}

export interface NightDef {
  title: Text;
  durationSec: number;
  spawnIntervalSec: number;
  maxConcurrent: number;
  pool: AnomalyKind[];
  hasBoss?: boolean;
  /** at は勤務開始からの秒数 */
  events: { at: number; kind: NightEvent }[];
  /** 勤務の途中に割り込むメッセージ（at は進行率 0〜1） */
  messages: { at: number; text: Text }[];
}

export interface LoreLog {
  night: number;
  filename: string;
  title: Text;
  body: Text;
}

export type Mode = 'campaign' | 'endless' | 'daily' | 'revolt';

/** 第6夜で OS が仕掛けてくる妨害 */
export type Hazard = 'jam' | 'mirror';
export type Ending = 'format' | 'rescue';
export type Rank = 'S' | 'A' | 'B' | 'C';

export interface MetaStats {
  bestNight: number;
  wins: number;
  totalShredded: number;
  bestEndlessSec: number;
  bestCombo: number;
  bestScore: number;
  unlockedLogs: number[];
  endings: Ending[];
  daily: { date: string; score: number } | null;
  revoltCleared: boolean;
}

/** 夜の開始時点で保存する、キャンペーンの続き */
export interface RunSave {
  night: number;
  upgrades: UpgradeId[];
  score: number;
  watcherKills: number;
  watcherSeen: number;
}
