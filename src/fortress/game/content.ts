// 守りの設備と攻撃手段の一覧。数値はここだけで調整する。
export const GRID = 9;
export const MAX_LEVEL = 3;

export type BuildingId = 'core' | 'vault' | 'firewall' | 'antivirus' | 'edr' | 'ids' | 'honeypot' | 'sandbox';
export type UnitId = 'worm' | 'trojan' | 'spyware' | 'ransom' | 'ddos';
export type AbilityId = 'zeroday' | 'backdoor';

/** レベル1〜3の値 */
export type Levels = [number, number, number];

export interface BuildingSpec {
  name: string;
  icon: string;
  role: string;
  /** 現実ではどういうものか */
  real: string;
  hp: Levels;
  /** PCレベル1〜3で置ける数 */
  limit: Levels;
  dps?: Levels;
  range?: number;
  cost: number;
}

export const BUILDINGS: Record<BuildingId, BuildingSpec> = {
  core: { name: '管理サーバー', icon: '🖥', role: 'PCの心臓部。強化すると設備を増やせる', real: 'ここを乗っ取られると、ネットワーク全体を操られます。', hp: [910, 1300, 1820], limit: [1, 1, 1], cost: 600 },
  vault: { name: 'データ庫', icon: '🗄', role: 'コインを守る。壊されると盗まれる', real: '顧客情報などを置くファイルサーバー。攻撃者の最終目的です。', hp: [415, 600, 805], limit: [1, 2, 3], cost: 150 },
  firewall: { name: 'ファイアウォール', icon: '🧱', role: '通り道をふさぐ', real: '決めた通信だけを通す仕切り。重要な機器を分けて守ります。', hp: [585, 975, 1495], limit: [8, 12, 16], cost: 40 },
  antivirus: { name: 'ウイルス対策', icon: '🛡', role: '範囲内の1体を攻撃する', real: '既知のマルウェアを見つけて止めるソフト。定義の更新が大切です。', hp: [365, 495, 650], limit: [2, 3, 4], dps: [70, 100, 140], range: 2.3, cost: 180 },
  edr: { name: 'ふるまい検知', icon: '📡', role: '範囲内の全員を攻撃する', real: '怪しい動き方を監視して止める仕組み（EDR）。大量発生に強い。', hp: [340, 455, 600], limit: [0, 1, 2], dps: [25, 40, 55], range: 1.8, cost: 260 },
  ids: { name: '侵入検知', icon: '👁', role: '隠れた攻撃を見えるようにする', real: '通信を監視して侵入の兆しを知らせる装置（IDS）。', hp: [285, 390, 520], limit: [1, 1, 2], range: 2.8, cost: 160 },
  honeypot: { name: 'ハニーポット', icon: '🍯', role: '偽のデータ庫。攻撃を引きつける', real: 'わざと狙わせる囮のサーバー。手口の観察にも使われます。', hp: [650, 975, 1365], limit: [0, 1, 2], cost: 200 },
  sandbox: { name: '隔離トラップ', icon: '🪤', role: '近づくと発動。相手からは見えない', real: '怪しいプログラムを隔離された場所で動かして封じ込めます。', hp: [1, 1, 1], limit: [1, 2, 3], dps: [220, 340, 500], range: 1.3, cost: 120 },
};

export interface UnitSpec {
  name: string;
  icon: string;
  role: string;
  real: string;
  /** 編成に使う枠 */
  size: number;
  hp: Levels;
  dps: Levels;
  /** 1秒に進むマス */
  speed: number;
  range: number;
  target: 'any' | 'defense' | 'vault' | 'core';
}

export const UNITS: Record<UnitId, UnitSpec> = {
  worm: { name: 'ワーム', icon: '🪱', role: '安くて数が出せる。設備を壊すと増える', real: '自分で複製してネットワークに広がるマルウェアです。', size: 2, hp: [70, 100, 140], dps: [24, 32, 42], speed: 1.3, range: 0.2, target: 'any' },
  trojan: { name: 'トロイの木馬', icon: '🐴', role: '打たれ強い。防御設備を先に狙う', real: '便利なソフトのふりをして入り込み、裏で悪さをします。', size: 6, hp: [460, 640, 860], dps: [34, 46, 60], speed: 0.8, range: 0.2, target: 'defense' },
  spyware: { name: 'スパイウェア', icon: '🕵️', role: '対策に見つからず、データ庫へ一直線', real: '気づかれないように情報を集めて外へ送ります。', size: 4, hp: [100, 140, 190], dps: [42, 56, 74], speed: 1.6, range: 0.2, target: 'vault' },
  ransom: { name: 'ランサムウェア', icon: '🔐', role: '管理サーバーを狙う。壁に3倍の威力', real: 'ファイルを暗号化して身代金を要求します。備えはバックアップ。', size: 8, hp: [320, 440, 600], dps: [80, 108, 145], speed: 0.7, range: 0.2, target: 'core' },
  ddos: { name: 'DDoS ボット', icon: '🤖', role: '離れて撃つ。当てている防御を止める', real: '大量の通信を送りつけて、サービスを使えなくします。', size: 5, hp: [130, 180, 240], dps: [18, 25, 34], speed: 1, range: 2.6, target: 'defense' },
};

export const ABILITIES: Record<AbilityId, { name: string; icon: string; role: string }> = {
  zeroday: { name: 'ゼロデイ攻撃', icon: '⚡', role: '狙った周りの防御を6秒止める' },
  backdoor: { name: 'バックドア', icon: '🚪', role: '狙った周りの壁と設備に大ダメージ' },
};

export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
export const UNIT_IDS = Object.keys(UNITS) as UnitId[];
export const DEFENSES: BuildingId[] = ['antivirus', 'edr', 'ids'];
