// 潜入調査のデータの形。
export type HostKey = 'www' | 'int';
export type RouteKey = 'guess' | 'leak' | 'phish';
export type ObjectiveKind = 'steal' | 'culprit' | 'erase';

export interface Person { id: string; name: string; dept: string; pet: string; born: number; joined: number; hobby: number; posts: string[] }
export interface Host { key: HostKey; name: string; ip: string; users: Record<string, string>; files: Record<string, string[]> }

export interface Objective {
  kind: ObjectiveKind;
  title: string;
  brief: string[];
  /** steal: 持ち出すパス / erase: 消すパスすべて */
  paths: string[];
  /** culprit: 犯人のID */
  answer: string;
}

export interface Case {
  seed: number;
  company: string;
  domain: string;
  people: Person[];
  admin: Person;
  hosts: Record<HostKey, Host>;
  /** 公開サイトのパスと中身 */
  web: Record<string, string[]>;
  open: RouteKey[];
  objective: Objective;
  /** 管理者が内部サーバーに入ってくる、開始からの分。60分ごとに繰り返す */
  visit: number;
  /** 解けることを確かめるための手順(テスト用) */
  solutions: Partial<Record<RouteKey, string[]>>;
}
