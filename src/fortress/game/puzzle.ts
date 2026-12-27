// 実力が出る「読み解き」。脆弱性はバージョン、パスワードは漏えい例、偽メールは相手の事情から選ぶ。
import { createRng, shuffled } from '../../logic/rules';
import { HOST_IDS, type HostId } from './content';

export interface Puzzle { question: string; clues: string[]; options: string[]; answer: number }
export interface Profile { name: string; pet: string; hobby: string; joined: number; birthday: string }

const PRODUCTS: Record<HostId, [string, string]> = {
  web: ['HarborHTTP', 'HarborHTTPd'], mail: ['PostRelay', 'PostRoute'], vpn: ['GateVPN', 'GateView'], pc: ['ShareLink', 'ShareLine'],
  file: ['StoreSMB', 'StoreSFTP'], admin: ['RemoteDesk', 'RemoteDock'], db: ['QuartzSQL', 'QuartzNoSQL'], decoy: ['OldFTPd', 'OldHTTPd'],
};
const NAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村'];
const PETS = ['Sora', 'Momo', 'Kotaro', 'Hana', 'Maru', 'Rin', 'Leo', 'Choco'];
const HOBBIES = ['Tennis', 'Camp', 'Guitar', 'Ramen', 'Soccer', 'Anime', 'Coffee', 'Fishing'];
const LURES = [
  { dept: '経理部', event: '月末の請求書処理に追われている', subject: '【取引先】請求書の差し替えのお願い' },
  { dept: '営業部', event: '来週、大阪へ出張する予定', subject: '【旅行代理店】ご予約の新幹線が変更になりました' },
  { dept: '人事部', event: '年末調整の書類を回収している', subject: '【要対応】年末調整の提出書類に不備があります' },
  { dept: '情報システム部', event: '社内システムの移行を担当している', subject: '【保守業者】移行ツールの更新版を送付します' },
  { dept: '広報部', event: '展示会の出展準備をしている', subject: '【展示会事務局】出展者向け案内が更新されました' },
];
const PATTERNS: { label: string; make: (p: Profile) => string }[] = [
  { label: 'ペットの名前 + 入社年', make: (p) => `${p.pet}${p.joined}` },
  { label: '趣味 + 入社年', make: (p) => `${p.hobby}${p.joined}` },
  { label: 'ペットの名前 + 誕生日', make: (p) => `${p.pet}${p.birthday}` },
  { label: '趣味 + 誕生日', make: (p) => `${p.hobby}${p.birthday}` },
];

const rng = (seed: number, host: HostId, salt: number) => createRng((seed + HOST_IDS.indexOf(host) * 977 + salt * 7919) >>> 0);
const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

export function profileOf(seed: number, host: HostId): Profile {
  const r = rng(seed, host, 1);
  const two = (n: number) => String(n).padStart(2, '0');
  return { name: pick(NAMES, r), pet: pick(PETS, r), hobby: pick(HOBBIES, r), joined: 2012 + Math.floor(r() * 13), birthday: `${two(1 + Math.floor(r() * 12))}${two(1 + Math.floor(r() * 28))}` };
}

const version = (n: number) => `${Math.floor(n / 100)}.${Math.floor(n / 10) % 10}.${n % 10}`;
const versionNumber = (seed: number, host: HostId) => 230 + Math.floor(rng(seed, host, 2)() * 220);
export const serviceOf = (seed: number, host: HostId) => `${PRODUCTS[host][0]} ${version(versionNumber(seed, host))}`;
/** 過去に漏れた古いパスワード。並び方の癖が分かる */
export const leakOf = (seed: number, host: HostId) => `${PATTERNS[Math.floor(rng(seed, host, 3)() * PATTERNS.length)].make(profileOf(seed, host))}!`;
export const lureOf = (seed: number) => pick(LURES, rng(seed, 'pc', 4));

function exploitPuzzle(seed: number, host: HostId): Puzzle {
  const r = rng(seed, host, 5);
  const [product, lookalike] = PRODUCTS[host];
  const v = versionNumber(seed, host);
  const n = (max: number) => Math.floor(r() * max);
  const entry = (name: string, from: number, to: number) => `VDB-2026-${String(1000 + n(9000))} | ${name} ${version(from)} ～ ${version(to)}`;
  const right = entry(product, v - 1 - n(12), v + n(6));
  const options = shuffled([right, entry(product, v - 24, v - 1 - n(3)), entry(product, v + 1 + n(3), v + 24), entry(lookalike, v - 8, v + 8)], r);
  return { question: 'このバージョンに効く脆弱性はどれ？', clues: [`稼働中: ${serviceOf(seed, host)}`], options, answer: options.indexOf(right) };
}

function crackPuzzle(seed: number, host: HostId, known: boolean): Puzzle {
  const p = profileOf(seed, host);
  const leak = leakOf(seed, host);
  return {
    question: 'どの作り方の辞書で解析する？',
    clues: [`過去の漏えい例: ${leak}`, known ? `担当 ${p.name}: ペット ${p.pet} / 趣味 ${p.hobby} / 入社 ${p.joined}年 / 誕生日 ${p.birthday}` : '担当者の情報がありません(osint pc で調べられます)'],
    options: PATTERNS.map((x) => x.label),
    answer: PATTERNS.findIndex((x) => `${x.make(p)}!` === leak),
  };
}

function phishPuzzle(seed: number, known: boolean): Puzzle {
  const target = lureOf(seed);
  const r = rng(seed, 'pc', 6);
  const options = shuffled([target, ...shuffled(LURES.filter((l) => l !== target), r).slice(0, 3)], r).map((l) => l.subject);
  return {
    question: 'どの件名なら開いてもらえる？',
    clues: [known ? `宛先: ${target.dept} ${profileOf(seed, 'pc').name}さん。${target.event}` : '相手の事情が分かりません(osint pc で調べられます)'],
    options, answer: options.indexOf(target.subject),
  };
}

export function puzzleFor(seed: number, type: string, host: HostId, known: boolean): Puzzle | null {
  if (type === 'exploit') return exploitPuzzle(seed, host);
  if (type === 'crack') return crackPuzzle(seed, host, known);
  if (type === 'phish') return phishPuzzle(seed, known);
  return null;
}
