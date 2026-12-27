// 打たれた1行を受け取り、状況を進める。乱数は使わないので、入力の列から同じ状況を作り直せる。
import { clockText, generate } from './generate';
import type { Case, HostKey } from './types';
import { HOBBIES } from './words';

export interface Line { kind: 'cmd' | 'ok' | 'fail' | 'alert' | 'info'; text: string }
export interface Shell { host: HostKey; user: string; cwd: string }
export interface Doc { title: string; lines: string[] }

export interface Session {
  case: Case;
  minute: number;
  alert: number;
  shells: Shell[];
  /** パスワード入力を待っている接続先 */
  auth: { host: HostKey; user: string } | null;
  chat: string[];
  docs: Doc[];
  known: HostKey[];
  removed: string[];
  wiped: HostKey[];
  locked: string[];
  wrongReports: number;
  hints: number;
  result: '' | 'win' | 'lose';
  /** 端末に出た直近の行(再開したときに出し直す) */
  screen: Line[];
}

export const LIMIT = 100;
/** パスワード入力をやめるときに送る行 */
export const CANCEL = '^C';
const SCREEN_LINES = 80;
/** 打った行ごとに進む分。フォルダの移動では進まない(ボタンで1段ずつ開いても不利にならないように) */
const COSTS: Record<string, number> = { help: 0, ls: 0, cd: 0, nmap: 4, ssh: 2, phish: 6, scp: 3 };
const WARN = 40;
const LOCKDOWN = 70;

export const createSession = (seed: number): Session => ({
  case: generate(seed), minute: 0, alert: 0, shells: [], auth: null, chat: [], docs: [], known: [], removed: [], wiped: [], locked: [], wrongReports: 0, hints: 0, result: '', screen: [],
});

export const here = (s: Session): Shell | undefined => s.shells[s.shells.length - 1];
export const promptOf = (s: Session): string => {
  if (s.auth) return `${s.auth.user}@${s.case.hosts[s.auth.host].ip}'s password:`;
  const at = here(s);
  return at ? `${at.user}@${s.case.hosts[at.host].name}:${at.cwd}$` : 'you@kali:~$';
};

type Out = Line[];
const say = (out: Out, text: string, kind: Line['kind'] = 'info') => { out.push({ kind, text }); };
const chat = (s: Session, out: Out, text: string) => {
  const line = `${clockText(s.minute)} ${s.case.admin.name.split(' ')[0]}(管理): ${text}`;
  s.chat.push(line);
  say(out, `[社内チャット傍受] ${line}`, 'alert');
};

/** 警戒が一線を越えるたびに、管理者が動く */
function raise(s: Session, out: Out, amount: number, why: string): void {
  const before = s.alert;
  s.alert = Math.max(0, Math.min(LIMIT, s.alert + amount));
  if (amount > 0) say(out, `警戒 +${amount}: ${why}`, 'fail');
  if (before < WARN && s.alert >= WARN) chat(s, out, 'なんか今夜、サーバーのログ多くない？ちょっと見ておきます。');
  if (before < LOCKDOWN && s.alert >= LOCKDOWN && s.alert < LIMIT) {
    const user = s.shells[0]?.user;
    chat(s, out, user ? `${user} のアカウント、不審なので止めました。` : '怪しい。監視を強めます。');
    if (user) {
      s.locked.push(user);
      s.shells = [];
      s.auth = null;
      say(out, '接続が強制的に切られた。別の入り口を探せ。', 'alert');
    }
  }
  if (s.alert >= LIMIT && !s.result) {
    chat(s, out, '侵入されてる！回線を抜きます！');
    s.shells = [];
    s.auth = null;
    s.result = 'lose';
    say(out, '回線が切断された。任務失敗。', 'alert');
  }
}

const resolve = (cwd: string, path: string): string => {
  const parts: string[] = [];
  for (const p of (path.startsWith('/') ? path : `${cwd}/${path.replace(/^~/, '.')}`).split('/')) {
    if (p === '..') parts.pop();
    else if (p && p !== '.') parts.push(p);
  }
  return `/${parts.join('/')}`;
};

export function filesOf(s: Session, host: HostKey): string[] {
  return Object.keys(s.case.hosts[host].files).filter((f) => !s.removed.includes(`${host}:${f}`));
}

/** フォルダの中身。フォルダ名は末尾に / が付く */
export function listDir(s: Session, host: HostKey, dir: string): string[] {
  const prefix = dir === '/' ? '/' : `${dir}/`;
  const names = filesOf(s, host).filter((f) => f.startsWith(prefix)).map((f) => {
    const rest = f.slice(prefix.length);
    return rest.includes('/') ? `${rest.split('/')[0]}/` : rest;
  });
  return [...new Set(names)].sort();
}

function keep(s: Session, title: string, lines: string[]): void {
  if (!s.docs.some((d) => d.title === title)) s.docs.push({ title, lines });
}

const HELP_OUT = [
  '調べる: nmap 相手 / curl ページ(例 curl /staff) / sns 社員ID',
  '入る:   ssh ユーザー@IP / phish 社員ID (件名を選んで偽メール)',
];
const HELP_IN = [
  '読む:   ls [場所] / cd 場所 / cat ファイル / grep 言葉 ファイル',
  '動く:   ssh ユーザー@IP / exit / wipe(自分の足跡を消す) / wait(5分待つ)',
  '目的:   scp ファイル(持ち出す) / rm ファイル(消す) / report 社員ID(報告)',
];

function connect(s: Session, out: Out, target: string): void {
  const [user, address] = target.split('@');
  const host = (Object.keys(s.case.hosts) as HostKey[]).find((k) => {
    const h = s.case.hosts[k];
    return address === h.ip || address === h.name || address === `${h.name}.internal` || (k === 'www' && address === `www.${s.case.domain}`);
  });
  if (!user || !address) return say(out, '使い方: ssh ユーザー名@IPアドレス', 'fail');
  if (!host) return say(out, `ssh: ${address} が見つかりません`, 'fail');
  if (host === 'int' && !here(s)) return say(out, 'ssh: 接続がタイムアウトしました(社内からしか届かないようだ)', 'fail');
  s.auth = { host, user };
}

function login(s: Session, out: Out, password: string): void {
  const { host, user } = s.auth!;
  s.auth = null;
  const target = s.case.hosts[host];
  if (s.locked.includes(user)) return say(out, 'このアカウントは停止されています。', 'fail');
  if (target.users[user] !== password) {
    say(out, 'Permission denied, please try again.', 'fail');
    return raise(s, out, 14, 'ログイン失敗が記録された');
  }
  s.shells.push({ host, user, cwd: '/' });
  if (!s.known.includes(host)) s.known.push(host);
  say(out, `ログインに成功しました。${target.name} (${target.ip})`, 'ok');
  if (host === 'int') say(out, 'Last login の記録は /var/log/lastlog にあります。');
}

function phish(s: Session, out: Out, id: string, word: string): void {
  const person = s.case.people.find((p) => p.id === id);
  if (!person) return say(out, '使い方: phish 社員ID 件名キー(IDは /staff で確認)', 'fail');
  if (!word) {
    say(out, `${person.name}さんに送る件名を選ぶ。本人が開きたくなるものを。`);
    HOBBIES.forEach((h) => say(out, `  phish ${id} ${h.word.padEnd(8)} 「${h.subject}」`));
    return;
  }
  const hobby = HOBBIES.findIndex((h) => h.word === word);
  if (hobby < 0) return say(out, `件名キー ${word} はありません。phish ${id} で一覧を表示します。`, 'fail');
  if (person === s.case.admin || !s.case.open.includes('phish')) {
    say(out, `${person.name}さんは開かずに、情報システムへ通報した。`, 'fail');
    return raise(s, out, 40, '偽メールが通報された');
  }
  if (person.hobby !== hobby) {
    say(out, '返事がない。迷惑メールに振り分けられたようだ。', 'fail');
    return raise(s, out, 18, '不審なメールが記録された');
  }
  const password = s.case.hosts.www.users[person.id];
  say(out, `${person.name}さんが偽のログイン画面に入力した！`, 'ok');
  say(out, `取得: ${person.id} / ${password}`, 'ok');
  keep(s, `入手した認証(${person.id})`, [`ユーザー: ${person.id}`, `パスワード: ${password}`]);
}

function removeFile(s: Session, out: Out, host: HostKey, path: string): void {
  if (!filesOf(s, host).includes(path)) return say(out, `rm: ${path}: そのファイルはありません`, 'fail');
  s.removed.push(`${host}:${path}`);
  say(out, `削除しました: ${path}`, 'ok');
  const { objective } = s.case;
  if (objective.kind !== 'erase' || host !== 'int' || !objective.paths.includes(path)) return raise(s, out, 30, '必要なファイルが消えたと騒ぎになった');
  if (objective.paths.every((p) => s.removed.includes(`int:${p}`))) s.result = 'win';
  else say(out, '名簿を1つ消した。控えがどこかに残っていないか？');
}

function report(s: Session, out: Out, id: string): void {
  const { objective } = s.case;
  if (objective.kind !== 'culprit') return say(out, 'この任務では、報告は不要です。', 'fail');
  if (!s.known.includes('int')) return say(out, '依頼主: 証拠もなしに名指しはできない。まず社内の記録を手に入れてくれ。', 'fail');
  if (!s.case.people.some((p) => p.id === id)) return say(out, '使い方: report 社員ID', 'fail');
  if (id === objective.answer) {
    s.result = 'win';
    return say(out, `依頼主: ${id} の端末から証拠が出た。見事だ。`, 'ok');
  }
  s.wrongReports++;
  say(out, '依頼主: その人には、できないはずだ。記録をもう一度突き合わせてくれ。', 'fail');
  if (s.wrongReports >= 2) s.result = 'lose';
}

/** ログインした先で使う命令 */
function inside(s: Session, out: Out, at: Shell, verb: string, args: string[]): void {
  const files = s.case.hosts[at.host].files;
  const path = args.length ? resolve(at.cwd, args[args.length - 1]) : at.cwd;
  const exists = filesOf(s, at.host).includes(path);
  const missing = () => say(out, `${verb}: ${args.join(' ')}: そのファイルはありません`, 'fail');
  switch (verb) {
    case 'ls': {
      const names = listDir(s, at.host, path);
      return say(out, names.join('   ') || '(何もありません)');
    }
    case 'cd': {
      if (path !== '/' && !listDir(s, at.host, path).length) return say(out, `cd: ${args[0]}: そのフォルダはありません`, 'fail');
      at.cwd = path;
      return;
    }
    case 'cat': {
      if (!exists) return missing();
      files[path].forEach((l) => say(out, l));
      return keep(s, `${s.case.hosts[at.host].name}:${path}`, files[path]);
    }
    case 'grep': {
      if (args.length < 2 || !exists) return say(out, '使い方: grep 言葉 ファイル', 'fail');
      const hits = files[path].filter((l) => l.includes(args[0]));
      (hits.length ? hits : ['(一致なし)']).forEach((l) => say(out, l));
      return;
    }
    case 'whoami': return say(out, at.user);
    case 'rm': return args.length ? removeFile(s, out, at.host, path) : say(out, '使い方: rm ファイル', 'fail');
    case 'scp': {
      if (!exists) return missing();
      say(out, `${path} -> you@kali:~/loot/  100%`, 'ok');
      const { objective } = s.case;
      if (objective.kind === 'steal' && at.host === 'int' && objective.paths[0] === path) { s.result = 'win'; return; }
      say(out, '依頼主: これではない。', 'fail');
      return raise(s, out, 12, '社外へのファイル転送が記録された');
    }
    case 'wipe': {
      if (s.wiped.includes(at.host)) return say(out, 'この機器の記録は、もう消せる分がありません。', 'fail');
      s.wiped.push(at.host);
      say(out, '自分の接続記録を消した。', 'ok');
      return raise(s, out, -25, '');
    }
    default: return say(out, `${verb}: コマンドが見つかりません。help で一覧。`, 'fail');
  }
}

function dispatch(s: Session, out: Out, verb: string, args: string[]): void {
  const at = here(s);
  switch (verb) {
    case 'help': return [...HELP_OUT, ...HELP_IN].forEach((l) => say(out, l));
    case 'wait':
      s.minute += 4;
      return say(out, `息をひそめて待った。現在 ${clockText(s.minute + 1)}`);
    case 'nmap': {
      const host = !args[0] || args[0].includes(s.case.domain) || args[0] === s.case.hosts.www.ip ? 'www' : 'int';
      if (host === 'int' && !at) return say(out, 'nmap: 社内の機器には、外から届きません。', 'fail');
      if (!s.known.includes(host)) s.known.push(host);
      const h = s.case.hosts[host];
      [`Nmap scan report for ${h.ip}`, '22/tcp  open  ssh', host === 'www' ? '80/tcp  open  http (curl / で閲覧)' : '445/tcp open  file sharing'].forEach((l) => say(out, l));
      return raise(s, out, 6, 'ポートスキャンが検知された');
    }
    case 'curl': {
      const page = `/${(args[0] ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '')}`;
      const key = s.case.web[page] ? page : s.case.web[`${page}/`] ? `${page}/` : '';
      if (!key) return say(out, '404 Not Found', 'fail');
      s.case.web[key].forEach((l) => say(out, l));
      return keep(s, `Web ${key}`, s.case.web[key]);
    }
    case 'sns': {
      const person = s.case.people.find((p) => p.id === args[0]);
      if (!person) return say(out, '使い方: sns 社員ID(IDは curl /staff で確認)', 'fail');
      const lines = person.posts.map((p) => `・${p}`);
      say(out, `${person.name} の公開投稿`);
      lines.forEach((l) => say(out, l));
      return keep(s, `SNS ${person.id}`, lines);
    }
    case 'ssh': return connect(s, out, args[0] ?? '');
    case 'phish': return phish(s, out, args[0] ?? '', args[1] ?? '');
    case 'report': return report(s, out, args[0] ?? '');
    case 'exit':
      if (!at) return say(out, '切断する接続がありません。', 'fail');
      s.shells.pop();
      return say(out, '接続を閉じました。');
    default:
      if (at) return inside(s, out, at, verb, args);
      return say(out, `${verb}: ここでは使えません。help で一覧。`, 'fail');
  }
}

/** 管理者の点検の時間に内部サーバーにいると、見つかる */
function patrol(s: Session, out: Out, before: number): void {
  const cycle = (m: number) => Math.floor((m - s.case.visit + 60) / 60);
  const during = (s.minute - s.case.visit + 60) % 60 < 8;
  const inInternal = s.shells.some((x) => x.host === 'int');
  if (inInternal && (during || cycle(s.minute) > cycle(before)) && !s.result) {
    chat(s, out, '点検で入ったら、知らないセッションがある。切ります。');
    s.shells = s.shells.filter((x) => x.host !== 'int');
    s.auth = null;
    raise(s, out, 40, '管理者に接続を見られた');
  }
}

export function execute(s: Session, input: string): Line[] {
  const out: Out = [];
  const text = input.trim();
  if (s.result || !text) return out;
  const before = s.minute;
  if (s.auth && text === CANCEL) {
    s.auth = null;
    say(out, '^C', 'cmd');
  } else if (s.auth) {
    say(out, `${promptOf(s)} ${'*'.repeat(Math.min(12, text.length))}`, 'cmd');
    s.minute += 1;
    login(s, out, text);
  } else {
    const [verb, ...args] = text.split(/\s+/);
    say(out, `${promptOf(s)} ${text}`, 'cmd');
    s.minute += COSTS[verb] ?? 1;
    dispatch(s, out, verb.toLowerCase(), args);
  }
  patrol(s, out, before);
  s.screen = [...s.screen, ...out].slice(-SCREEN_LINES);
  return out;
}

export const replay = (seed: number, inputs: string[], hints = 0): Session => {
  const s = createSession(seed);
  inputs.forEach((i) => execute(s, i));
  s.hints = hints;
  return s;
};

export interface Score { grade: 'S' | 'A' | 'B' | 'C' | '-'; points: number }
export function scoreOf(s: Session): Score {
  if (s.result !== 'win') return { grade: '-', points: 0 };
  const points = Math.max(0, 100 - Math.round(s.alert / 2) - Math.max(0, s.minute - 30) - s.hints * 10 - s.wrongReports * 15);
  return { grade: points >= 85 ? 'S' : points >= 65 ? 'A' : points >= 40 ? 'B' : 'C', points };
}

/** 今の状況から、次に考えることを返す。答えは言わない */
export function hintOf(s: Session): string {
  if (!s.docs.some((d) => d.title === 'Web /staff')) return 'まず会社を知ろう。curl /staff で社員一覧、curl /robots.txt で隠したい場所が分かる。';
  if (!s.shells.length) {
    return 'sns 社員ID で全員の投稿を読もう。パスワードの作り方をこぼす人、公開された控え(/bak/)、趣味に合わせた偽メール(phish)…3つのうち2つは通用する。';
  }
  if (!s.shells.some((x) => x.host === 'int')) return 'ls と cat で中を読む。/etc/hosts に社内の機器、/var/www/app にメンテ用のメモがある。';
  if (s.case.objective.kind === 'steal') return '/srv/data の中に承認の記録がある。版の名前にだまされないこと。';
  if (s.case.objective.kind === 'culprit') return '転送の記録の「時刻」と「端末」を、退館の記録と端末の一覧に突き合わせる。';
  return '名簿は定期的に控えを取られている。/etc/crontab を読もう。';
}
