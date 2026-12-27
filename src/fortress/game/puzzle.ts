// 実力が出る「読み解き」。版数、漏えいした癖、相手の事情、応答、権限を読んで選ぶ。
import { createRng, shuffled } from '../../logic/rules';
import { HOST_IDS, type HostId } from './content';

export interface Puzzle { question: string; clues: string[]; options: string[]; answer: number }
export interface Profile { name: string; pet: string; hobby: string; joined: number; birthday: string }

export const MAX_OPTIONS = 6;

const PRODUCTS: Record<HostId, [string, string]> = {
  web: ['HarborHTTP', 'HarborHTTPd'], mail: ['PostRelay', 'PostRoute'], vpn: ['GateVPN', 'GateView'], pc: ['ShareLink', 'ShareLine'],
  file: ['StoreSMB', 'StoreSFTP'], admin: ['RemoteDesk', 'RemoteDock'], db: ['QuartzSQL', 'QuartzNoSQL'], decoy: ['OldFTPd', 'OldHTTPd'],
};
const NAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '松本'];
const PETS = ['Sora', 'Momo', 'Kotaro', 'Hana', 'Maru', 'Rin', 'Leo', 'Choco', 'Mugi', 'Kuro', 'Fuku', 'Yuzu'];
const HOBBIES = ['Tennis', 'Camp', 'Guitar', 'Ramen', 'Soccer', 'Anime', 'Coffee', 'Fishing', 'Travel', 'Sauna', 'Bike', 'Shogi'];
const LURES = [
  { dept: '経理部', event: '月末の請求書処理に追われている', subject: '【取引先】請求書の差し替えのお願い' },
  { dept: '営業部', event: '来週、大阪へ出張する予定', subject: '【旅行代理店】ご予約の新幹線が変更になりました' },
  { dept: '人事部', event: '年末調整の書類を回収している', subject: '【要対応】年末調整の提出書類に不備があります' },
  { dept: '情報システム部', event: '社内システムの移行を担当している', subject: '【保守業者】移行ツールの更新版を送付します' },
  { dept: '広報部', event: '展示会の出展準備をしている', subject: '【展示会事務局】出展者向け案内が更新されました' },
  { dept: '総務部', event: 'オフィスの引っ越しを仕切っている', subject: '【引越業者】見積書の内容をご確認ください' },
  { dept: '採用担当', event: '中途採用の応募を受け付けている', subject: '【応募者】職務経歴書を送付いたします' },
  { dept: '購買部', event: '新しい仕入先を探している', subject: '【新規取引】製品カタログと価格表のご案内' },
  { dept: '役員秘書', event: '役員の会食を手配している', subject: '【会食会場】ご予約内容の確認書' },
  { dept: '開発部', event: '外注先と仕様を詰めている', subject: '【外注先】仕様書の修正版をお送りします' },
];
const PATTERNS: { label: string; make: (p: Profile) => string }[] = [
  { label: 'ペットの名前 + 入社年', make: (p) => `${p.pet}${p.joined}` },
  { label: '趣味 + 入社年', make: (p) => `${p.hobby}${p.joined}` },
  { label: 'ペットの名前 + 誕生日', make: (p) => `${p.pet}${p.birthday}` },
  { label: '趣味 + 誕生日', make: (p) => `${p.hobby}${p.birthday}` },
  { label: '誕生日 + ペットの名前', make: (p) => `${p.birthday}${p.pet}` },
  { label: '入社年 + 趣味', make: (p) => `${p.joined}${p.hobby}` },
];
const PARAMS = ['/item?id=', '/search?q=', '/login?user=', '/news?page=', '/list?sort=', '/cart?ref=', '/doc?name=', '/help?topic='];
const SAFE = ['200 OK (0件)', '200 OK 入力が記号として表示された', '403 Forbidden', '404 Not Found', '400 Bad Request', '500 タイムアウト', '302 Redirect /top'];
const SERVICES = ['backupd', 'printspool', 'updater', 'logrotate', 'indexer', 'telemetry', 'scheduler', 'antiscan'];

const rng = (seed: number, host: HostId, salt: number) => createRng((seed + HOST_IDS.indexOf(host) * 977 + salt * 7919) >>> 0);
const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];
/** 正解1つと外れを混ぜる */
function mix(right: string, wrong: string[], count: number, random: () => number): { options: string[]; answer: number } {
  const options = shuffled([right, ...shuffled(wrong, random).slice(0, count - 1)], random);
  return { options, answer: options.indexOf(right) };
}

/** 機能ごとに、有効かどうかが機器によって違う */
const FEATURES = ['webdav', 'gzip', 'remote-admin', 'file-upload', 'guest-login', 'auto-sync'];
/** 有効な機能2つと、無効な機能1つ */
export function featuresOf(seed: number, host: HostId): { on: [string, string]; off: string } {
  const [a, b, off] = shuffled(FEATURES, rng(seed, host, 11));
  return { on: [a, b], off };
}
const GROUPS = ['users', 'backup-ops', 'print-ops', 'developers', 'helpdesk', 'auditors'];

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

function exploitPuzzle(seed: number, host: HostId, count: number): Puzzle {
  const r = rng(seed, host, 5);
  const [product, lookalike] = PRODUCTS[host];
  const v = versionNumber(seed, host);
  const features = featuresOf(seed, host);
  const n = (max: number) => Math.floor(r() * max);
  const entry = (name: string, from: number, to: number, needs: string) => `VDB-2026-${String(1000 + n(9000))} | ${name} ${version(from)} ～ ${version(to)} | 条件: ${needs}`;
  const right = entry(product, v - 1 - n(12), v + n(6), features.on[n(2)]);
  // 版数は合うが、必要な機能が切ってある。これは必ず混ぜる
  const trap = entry(product, v - 1 - n(9), v + 1 + n(6), features.off);
  const wrong = [
    entry(product, v - 24, v - 1 - n(3), features.on[0]), entry(product, v + 1 + n(3), v + 24, features.on[1]), entry(lookalike, v - 8, v + 8, features.on[0]),
    entry(product, v - 60, v - 30, features.on[1]), entry(lookalike, v - 3, v + 3, features.on[1]),
  ];
  const options = shuffled([right, trap, ...shuffled(wrong, r).slice(0, count - 2)], r);
  return { question: 'この機器に実際に効く脆弱性はどれ？', clues: [`稼働中: ${serviceOf(seed, host)}`, `有効な機能: ${features.on.join(', ')}`], options, answer: options.indexOf(right) };
}

function crackPuzzle(seed: number, host: HostId, known: boolean, count: number): Puzzle {
  const p = profileOf(seed, host);
  const leak = leakOf(seed, host);
  const right = PATTERNS.find((x) => `${x.make(p)}!` === leak)!.label;
  return {
    question: 'どの作り方の辞書で解析する？',
    clues: [`過去の漏えい例: ${leak}`, known ? `担当 ${p.name}: ペット ${p.pet} / 趣味 ${p.hobby} / 入社 ${p.joined}年 / 誕生日 ${p.birthday}` : '担当者の情報がありません(osint pc で調べられます)'],
    ...mix(right, PATTERNS.map((x) => x.label).filter((l) => l !== right), count, rng(seed, host, 8)),
  };
}

function phishPuzzle(seed: number, known: boolean, count: number): Puzzle {
  const target = lureOf(seed);
  return {
    question: 'どの件名なら開いてもらえる？',
    clues: [known ? `宛先: ${target.dept} ${profileOf(seed, 'pc').name}さん。${target.event}` : '相手の事情が分かりません(osint pc で調べられます)'],
    ...mix(target.subject, LURES.filter((l) => l !== target).map((l) => l.subject), count, rng(seed, 'pc', 6)),
  };
}

function sqliPuzzle(seed: number, count: number): Puzzle {
  const r = rng(seed, 'web', 9);
  const params = shuffled(PARAMS, r);
  const right = `GET ${params[0]}'  →  500 SQL syntax error near "'"`;
  const wrong = params.slice(1).map((p) => `GET ${p}'  →  ${pick(SAFE, r)}`);
  return { question: 'どの入力欄が無防備？', clues: ['記号を1つ送ってみた時の応答ログです。'], ...mix(right, wrong, count, r) };
}

function privescPuzzle(seed: number, host: HostId, count: number): Puzzle {
  const r = rng(seed, host, 10);
  const names = shuffled(SERVICES, r);
  const [mine, also, other, another] = shuffled(GROUPS, r);
  const line = (name: string, user: string, group: string) => `${name.padEnd(11)} 実行権限:${user} / 書き換えできる人:${group}`;
  const right = line(names[0], 'SYSTEM', r() < 0.5 ? mine : also);
  const wrong = [
    line(names[1], 'SYSTEM', other), line(names[2], 'user', mine), line(names[3], 'SYSTEM', 'administrators'),
    line(names[4], 'SERVICE', also), line(names[5], 'SYSTEM', another),
  ];
  return {
    question: '管理者になる足がかりにできるのは？',
    clues: [`あなたの所属グループ: ${mine}, ${also}`, '一番強い権限(SYSTEM)で動き、あなたが中身を書き換えられるサービスを探します。'],
    ...mix(right, wrong, count, r),
  };
}

export function puzzleFor(seed: number, type: string, host: HostId, known: boolean, count = 4): Puzzle | null {
  switch (type) {
    case 'exploit': return exploitPuzzle(seed, host, count);
    case 'crack': return crackPuzzle(seed, host, known, count);
    case 'phish': return phishPuzzle(seed, known, count);
    case 'sqli': return sqliPuzzle(seed, count);
    case 'privesc': return privescPuzzle(seed, host, count);
    default: return null;
  }
}
