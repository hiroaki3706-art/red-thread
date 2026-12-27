// ハッキングの進行。乱数は使わないので、サーバーが同じ操作列から同じ結果を出せる。
import { featuresOf, leakOf, profileOf, puzzleFor, serviceOf, lureOf, type Puzzle } from './puzzle';
import { CONTROL_IDS, HOST_IDS, INTERNET_FACING, REAL_HOSTS, type ControlId, type HostId, type RealHost, type ToolId } from './content';
import { GRADES, conditionOf, worldOf, type World } from './world';
import { unlockLevel } from './progress';

export interface Defense {
  patch: Record<RealHost, number>;
  password: Record<RealHost, number>;
  controls: Record<ControlId, number>;
}
export type Tools = Record<ToolId, number>;

export const ACTION_IDS = ['osint', 'scan', 'vuln', 'exploit', 'crack', 'phish', 'sqli', 'privesc', 'creds', 'login', 'exfil', 'encrypt', 'clearlog', 'zeroday'] as const;
export type ActionId = (typeof ACTION_IDS)[number];
export interface Action { type: ActionId; host: HostId; /** 読み解きで選んだ番号 */ choice?: number }

export const ACTIONS: Record<ActionId, { name: string; role: string; noise: number }> = {
  osint: { name: '公開情報を調べる', role: '社員のSNSなどから手がかりを集める。気づかれない', noise: 0 },
  scan: { name: 'ポートスキャン', role: '開いている入口を調べる。最初の一歩', noise: 3 },
  vuln: { name: '脆弱性診断', role: '守りの弱点を調べる。失敗を避けられる', noise: 5 },
  exploit: { name: '脆弱性を突く', role: '修正パッチの遅れを突いて侵入', noise: 9 },
  crack: { name: 'パスワード解析', role: '総当たりで侵入。目立つ', noise: 16 },
  phish: { name: '偽メールを送る', role: '社員をだまして社員PCに侵入', noise: 7 },
  sqli: { name: 'SQLインジェクション', role: 'Webアプリ経由で顧客情報の一部を抜く', noise: 12 },
  privesc: { name: '権限昇格', role: '一般ユーザーから管理者になる', noise: 8 },
  creds: { name: '認証情報を探す', role: '保存された他の機器のパスワードを集める', noise: 9 },
  login: { name: '盗んだ認証でログイン', role: '正規の利用者を装うので静か', noise: 3 },
  exfil: { name: 'データを持ち出す', role: '情報を外へ送る。成功すると報酬', noise: 15 },
  encrypt: { name: '暗号化して脅す', role: 'ランサムウェア。追加の報酬だが非常に目立つ', noise: 25 },
  clearlog: { name: 'ログを消す', role: '痕跡を消して追跡を遅らせる(2回まで)', noise: 0 },
  zeroday: { name: 'ゼロデイ攻撃', role: '未公表の弱点。どんな守りも破るが、大きく目立つ', noise: 18 },
};

export const MAX_ACTIONS = 60;
const LIMIT = 100;
const NETWORK: ActionId[] = ['scan', 'vuln', 'exploit', 'crack', 'phish', 'sqli', 'zeroday'];
/** 持ち出せる情報の割合 */
const SHARE = { file: 0.35, db: 0.65, sqli: 0.3 };
const DECOY_ALARM = [0, 20, 35, 50];

export interface Battle {
  defense: Defense;
  tools: Tools;
  trace: number;
  /** 0: 未侵入 1: 一般ユーザー 2: 管理者 */
  access: Record<HostId, number>;
  scanned: HostId[];
  diagnosed: HostId[];
  creds: HostId[];
  taken: string[];
  encrypted: HostId[];
  zerodays: number;
  wipes: number;
  count: number;
  /** この対戦の問題を決める番号 */
  seed: number;
  osint: boolean;
  world: World;
  /** ランクの厳しさ(0が通常) */
  grade: number;
  /** 攻撃者のレベル。解放していない手口は使えない */
  level: number;
  /** 回線から切り離された機器 */
  isolated: HostId[];
  /** 読み違えて警戒された手口("exploit:web" の形)。この侵入ではもう使えない */
  alerted: string[];
  /** 相手の担当者が反撃してくるか(研修と緊急対応では反撃しない) */
  reacts: boolean;
  /** 済んだ反撃の数 */
  reactions: number;
  mods: Mods;
}
/** 連続潜入の能力と特殊ルール。指定がなければ通常の対戦 */
export interface Mods {
  /** 追跡の増え方の倍率 */
  noise?: number;
  /** 読み解きで減らす選択肢の数 */
  optionCut?: number;
  zerodays?: number;
  /** 追跡され切る前に、1回だけ踏みとどまる */
  failsafe?: boolean;
  /** 操作できる回数 */
  limit?: number;
  noDiagnosis?: boolean;
}
export interface Options { grade?: number; level?: number; reacts?: boolean; mods?: Mods }
const FAILSAFE_TRACE = 60;

/** 追跡度がこの値に達すると、相手が順に手を打つ */
export const REACT_AT = { password: 50, isolate: 75 } as const;
/** 反撃で回線を抜かれる順(入口に近いものから) */
const CUT_ORDER: HostId[] = ['web', 'mail', 'vpn', 'pc', 'admin', 'file'];

export const emptyDefense = (): Defense => ({
  patch: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Record<RealHost, number>,
  password: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Record<RealHost, number>,
  controls: Object.fromEntries(CONTROL_IDS.map((c) => [c, 0])) as Record<ControlId, number>,
});

export interface Line { kind: 'cmd' | 'ok' | 'fail' | 'info' | 'alert' | 'soc'; text: string }

export const createBattle = (defense: Defense, tools: Tools, seed = 1, { grade = 0, level = 99, reacts = true, mods = {} }: Options = {}): Battle => ({
  defense, tools, seed, mods: { ...mods }, alerted: [], reacts, reactions: 0, osint: false, trace: 0, world: worldOf(seed), grade, level, isolated: [],
  access: Object.fromEntries(HOST_IDS.map((h) => [h, 0])) as Record<HostId, number>,
  scanned: [], diagnosed: [], creds: [], taken: [], encrypted: [],
  zerodays: (tools.exploit >= 3 ? 2 : 1) + conditionOf(seed).zerodays + (mods.zerodays ?? 0), wipes: 2, count: 0,
});

export const exists = (d: Defense, h: HostId) => h !== 'decoy' || d.controls.honeypot > 0;
const patchOf = (d: Defense, h: HostId) => (h === 'decoy' ? 0 : d.patch[h]);
const passwordOf = (d: Defense, h: HostId) => (h === 'decoy' ? 0 : d.password[h]);
const mfaOn = (d: Defense, h: HostId) => d.controls.mfa >= ({ vpn: 1, admin: 2, file: 3, db: 3 } as Partial<Record<HostId, number>>)[h]!;

/** ファイアウォールで塞がれた経路は通れない */
function linked(b: Battle, from: HostId, to: HostId): boolean {
  const d = b.defense;
  if (from === 'pc' && to === 'admin' && d.controls.firewall >= 2) return false;
  if (from === 'file' && to === 'db' && d.controls.firewall >= 3) return false;
  return b.world.links[from].includes(to) && exists(d, to);
}

export const reachable = (b: Battle, h: HostId): boolean =>
  exists(b.defense, h) && !b.isolated.includes(h) && (INTERNET_FACING.includes(h) || b.access[h] > 0 || HOST_IDS.some((from) => b.access[from] > 0 && linked(b, from, h)));

export const limitOf = (b: Battle): number => b.mods.limit ?? MAX_ACTIONS;
export const isOver = (b: Battle): boolean => b.trace >= LIMIT || b.count >= limitOf(b);

/** その操作が今できないなら、理由を返す */
export function blocked(b: Battle, { type, host }: Action): string {
  if (isOver(b)) return b.trace >= LIMIT ? '接続を切られました。' : 'これ以上は操作できません。';
  if (!exists(b.defense, host) || b.isolated.includes(host)) return 'その機器は見つかりません。';
  if ((type === 'encrypt' || type === 'clearlog') && b.level < unlockLevel(type)) return `レベル${unlockLevel(type)}で使えるようになります。`;
  const access = b.access[host];
  if (b.alerted.includes(`${type}:${host}`)) return '読み違えて警戒されました。この手はもう通じません。別の手口か経路を探してください。';
  if (type === 'osint') return host !== 'pc' ? '公開情報の調査は社員PCを選んで行います。' : b.osint ? '調査済みです。' : '';
  if (type === 'phish') return host !== 'pc' ? '偽メールの宛先は社員PCです。' : access ? 'すでに侵入しています。' : '';
  if (type === 'clearlog') return !access ? '侵入した機器でだけ消せます。' : !b.wipes ? 'もう消せるログがありません。' : '';
  if (!reachable(b, host)) return 'まだ届きません。手前の機器を乗っ取ってください。';
  if (type === 'scan') return b.scanned.includes(host) ? 'スキャン済みです。' : '';
  if (!b.scanned.includes(host) && !access) return '先にポートスキャンしてください。';
  switch (type) {
    case 'vuln': return b.mods.noDiagnosis ? 'この会社では診断できません。手がかりから読み解いてください。' : b.diagnosed.includes(host) ? '診断済みです。' : '';
    case 'exploit':
    case 'crack': return access ? 'すでに侵入しています。' : '';
    case 'sqli': return host !== 'web' ? 'SQLインジェクションはWebサーバーが対象です。' : b.taken.includes('sqli') || b.taken.includes('db') ? 'もう抜ける情報はありません。' : '';
    case 'zeroday': return !b.zerodays ? 'ゼロデイは使い切りました。' : access === 2 ? 'すでに管理者です。' : '';
    case 'privesc': return access === 0 ? '先に侵入してください。' : access === 2 ? 'すでに管理者です。' : '';
    case 'login': return access === 2 ? 'すでに管理者です。' : !b.creds.includes(host) ? 'この機器の認証情報を持っていません。' : '';
    case 'creds': return access < 2 ? '管理者権限が必要です。' : b.world.creds[host].every((h) => b.creds.includes(h)) ? 'ここには新しい認証情報はありません。' : '';
    case 'exfil': return host !== 'file' && host !== 'db' ? '持ち出せるのはファイルサーバーとデータベースです。' : access < 2 ? '管理者権限が必要です。' : b.taken.includes(host) ? '持ち出し済みです。' : '';
    case 'encrypt': return access < 2 ? '管理者権限が必要です。' : b.encrypted.includes(host) ? '暗号化済みです。' : '';
    default: return '';
  }
}

export const puzzleOf = (b: Battle, { type, host }: Action): Puzzle | null => puzzleFor(b.seed, type, host, b.osint, GRADES[b.grade].options - (b.mods.optionCut ?? 0));

export const succeeds = (b: Battle, action: Action): boolean => {
  const puzzle = puzzleOf(b, action);
  return (!puzzle || puzzle.answer === action.choice) && passes(b, action);
};

/** 守りに止められないか(選択の正しさは別。画面の見積もりにも使う) */
export function passes(b: Battle, { type, host }: Action): boolean {
  const d = b.defense;
  switch (type) {
    case 'exploit': return b.tools.exploit > patchOf(d, host);
    case 'crack': return b.tools.crack > passwordOf(d, host) && !mfaOn(d, host) && !(d.controls.firewall >= 1 && (host === 'web' || host === 'mail'));
    case 'phish': return b.tools.phish > d.controls.mailfilter;
    case 'sqli': return b.tools.sqli > d.controls.waf;
    case 'privesc': return b.tools.privesc > d.controls.edr;
    case 'login': return !mfaOn(d, host);
    default: return true;
  }
}

export function noiseOf(b: Battle, action: Action, ok = passes(b, action)): number {
  const { ids, edr, dlp } = b.defense.controls;
  const watch = action.type === 'exfil' ? 1 + 0.25 * ids + 0.35 * dlp : 1 + 0.25 * (NETWORK.includes(action.type) ? ids : edr);
  const hide = 1 - 0.15 * (b.tools.stealth - 1);
  return Math.round(ACTIONS[action.type].noise * watch * hide * (ok ? 1 : 1.6) * conditionOf(b.seed).noise * GRADES[b.grade].noise * (b.mods.noise ?? 1));
}

export const commandText = ({ type, host }: Action) => `${type} ${host}`;

/** 操作を1つ実行して、端末に出す行を返す */
export function act(b: Battle, action: Action): { error: string; lines: Line[] } {
  const error = blocked(b, action);
  if (error) return { error, lines: [] };
  const { type, host } = action;
  const puzzle = puzzleOf(b, action);
  if (puzzle && (action.choice === undefined || !puzzle.options[action.choice])) return { error: '使うものを選んでください。', lines: [] };
  const h = b.world.hosts[host];
  const d = b.defense;
  const ok = succeeds(b, action);
  const noise = noiseOf(b, action, ok);
  const wrong = Boolean(puzzle) && puzzle?.answer !== action.choice;
  const lines: Line[] = [{ kind: 'cmd', text: `$ ${commandText(action)}` }];
  const say = (text: string, kind: Line['kind'] = 'info') => lines.push({ kind, text });
  b.count++;
  switch (type) {
    case 'osint': {
      b.osint = true;
      const who = profileOf(b.seed, 'pc');
      const target = lureOf(b.seed);
      say('[*] 公開プロフィール、求人情報、SNSを照合中 ...');
      say(`[+] ${target.dept} ${who.name}さん: ${target.event}`, 'ok');
      say('[+] 各機器の担当者のプロフィールを取得しました', 'ok');
      break;
    }
    case 'scan':
      b.scanned.push(host);
      say(`Starting scan of ${h.domain} (${h.ip}) at ${clock(b)}`);
      say('PORT      STATE  SERVICE');
      h.ports.forEach((p) => say(`${`${p.split('/')[0]}/tcp`.padEnd(10)}open   ${p.split('/')[1]}`, 'ok'));
      say(`バージョン: ${serviceOf(b.seed, host)} / OS推定: ${h.os}`);
      say(`有効な機能: ${featuresOf(b.seed, host).on.join(', ')}`);
      say(`漏えい情報の照合: 担当者の古いパスワード「${leakOf(b.seed, host)}」を確認`);
      say(`Done: 1 host up, ${h.ports.length} ports open`);
      break;
    case 'vuln':
      b.diagnosed.push(host);
      say(`パッチ適用度 Lv${patchOf(d, host)} ／ パスワード強度 Lv${passwordOf(d, host)}${mfaOn(d, host) ? ' ／ 多要素認証あり' : ''}`, 'ok');
      if (host === 'web') say(`WAF Lv${d.controls.waf}`, 'ok');
      if (host === 'pc') say(`メール対策 Lv${d.controls.mailfilter}`, 'ok');
      say(`端末監視 Lv${d.controls.edr} ／ 侵入検知 Lv${d.controls.ids}`, 'ok');
      break;
    case 'exploit':
    case 'crack':
      say(type === 'exploit' ? `[*] モジュール ${puzzle?.options[action.choice ?? 0].split(' | ')[0]} を ${h.ip} に実行中 ...` : `[*] 辞書「${puzzle?.options[action.choice ?? 0]}」で ${h.domain} を解析中 ...`);
      say('[####################] 100%');
      if (ok) {
        b.access[host] = 1;
        say(`[+] シェルを取得しました (user@${h.domain})`, 'ok');
      } else if (wrong) say(type === 'exploit' ? '[-] 失敗: 版数か、必要な機能が合っていません' : '[-] 失敗: 辞書に一致するパスワードがありません', 'fail');
      else if (type === 'exploit') say('[-] 失敗: 修正パッチが適用されています', 'fail');
      else say(mfaOn(d, host) ? '[-] 失敗: 多要素認証を要求されました' : d.controls.firewall >= 1 && (host === 'web' || host === 'mail') ? '[-] 失敗: ファイアウォールがSSHを遮断しています' : '[-] 失敗: パスワードが強すぎます', 'fail');
      break;
    case 'phish':
      say(`To: ${profileOf(b.seed, 'pc').name}@corp.example  件名「${puzzle?.options[action.choice ?? 0]}」を送信 ...`);
      if (ok) {
        b.access.pc = 1;
        if (!b.scanned.includes('pc')) b.scanned.push('pc');
        say('[+] 社員が添付ファイルを開きました。社員PCに接続', 'ok');
      } else say(wrong ? '[-] 失敗: 心当たりがないと怪しまれ、通報されました' : '[-] 失敗: メール対策に隔離され、情報システム部に通報されました', 'fail');
      break;
    case 'sqli':
      say(`[*] ${puzzle?.options[action.choice ?? 0].split('  →  ')[0]} に細工した値を送信中 ...`);
      if (ok) {
        b.taken.push('sqli');
        say('[+] 顧客テーブルの一部を取得しました', 'ok');
      } else say(wrong ? '[-] 失敗: この入力欄はきちんと処理されています' : '[-] 403 Forbidden: WAFに遮断されました', 'fail');
      break;
    case 'privesc':
      if (ok) {
        b.access[host] = 2;
        say('[+] 管理者権限を取得しました', 'ok');
      } else say(wrong ? '[-] 失敗: そのサービスは足がかりになりません' : '[-] 端末監視(EDR)が不審なプロセスを停止しました', 'fail');
      break;
    case 'zeroday':
      b.zerodays--;
      b.access[host] = 2;
      if (!b.scanned.includes(host)) b.scanned.push(host);
      say(`[+] 未公表の脆弱性で ${h.domain} の管理者権限を取得`, 'ok');
      break;
    case 'creds': {
      const found = b.world.creds[host].filter((x) => !b.creds.includes(x));
      b.creds.push(...found);
      found.forEach((x) => say(`[+] 認証情報を発見: ${b.world.hosts[x].domain} の管理者`, 'ok'));
      break;
    }
    case 'login':
      if (ok) {
        b.access[host] = 2;
        say(`[+] administrator@${h.domain} としてログイン`, 'ok');
      } else say('[-] 失敗: 多要素認証を要求されました', 'fail');
      break;
    case 'exfil':
      b.taken.push(host);
      say(host === 'db' ? '[+] 顧客情報 48,210件を外部へ送信しました' : '[+] 社内文書 3.2GBを外部へ送信しました', 'ok');
      break;
    case 'encrypt':
      b.encrypted.push(host);
      say(d.controls.backup >= 3 ? `[!] ${h.domain} を暗号化 … 相手はバックアップから即復旧しました` : `[+] ${h.domain} を暗号化しました`, d.controls.backup >= 3 ? 'fail' : 'ok');
      break;
    case 'clearlog':
      b.wipes--;
      b.trace = Math.max(0, b.trace - 18);
      say(`[+] ${h.domain} のログを消去(追跡度が下がりました)`, 'ok');
      break;
  }
  if (wrong) {
    b.alerted.push(`${type}:${host}`);
    say('!! 相手が警戒しました。この機器には同じ手口がもう通じません', 'alert');
  }
  if (host === 'decoy' && type !== 'scan' && type !== 'vuln') {
    b.trace += DECOY_ALARM[d.controls.honeypot];
    say('!! これはおとりサーバーだった。監視チームが気づいた', 'alert');
  }
  b.trace = Math.min(LIMIT, b.trace + noise);
  if (b.trace >= LIMIT && b.mods.failsafe) {
    b.mods.failsafe = false;
    b.trace = FAILSAFE_TRACE;
    say('!! 追跡班は身代わり回線を追っていきました。次はありません', 'alert');
  }
  const watching = NETWORK.includes(type) ? d.controls.ids : d.controls.edr;
  if (watching && noise >= 6) say(`[傍受した監視アラート] ${clock(b)} ${ALERTS[type] ?? '不審な操作'} (重要度${noise >= 18 ? '高' : '中'}) 送信元 198.51.100.23 → ${h.ip}`, 'soc');
  if (b.trace >= LIMIT) say('!! 追跡されました。接続が遮断され、集めたデータはすべて失われました', 'alert');
  else react(b, host, say);
  return { error: '', lines };
}

/** 相手の担当者の反撃。追跡度だけで決まるので、同じ操作列なら同じ結果になる */
function react(b: Battle, current: HostId, say: (text: string, kind: Line['kind']) => void): void {
  if (!b.reacts) return;
  if (b.reactions === 0 && b.trace >= REACT_AT.password) {
    b.reactions = 1;
    const lost = b.creds.filter((h) => !b.access[h]);
    b.creds = b.creds.filter((h) => b.access[h]);
    say(lost.length ? '!! 相手の担当者がパスワードを変更しました。未使用の認証情報は使えません' : '!! 相手の担当者が調査を始めました。次は回線を抜いてきます', 'alert');
  }
  if (b.reactions === 1 && b.trace >= REACT_AT.isolate) {
    b.reactions = 2;
    const cut = CUT_ORDER.find((h) => h !== current && b.access[h] > 0);
    if (!cut) return;
    b.isolated.push(cut);
    b.access[cut] = 0;
    say(`!! 相手の担当者が ${b.world.hosts[cut].domain} の回線を抜きました`, 'alert');
  }
}

/** 端末に出す時刻。深夜2時13分から、操作のたびに進む(乱数を使わない) */
const clock = (b: Battle) => {
  const s = 2 * 3600 + 13 * 60 + b.count * 37;
  return [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
};
const ALERTS: Partial<Record<ActionId, string>> = {
  scan: 'ポートスキャンを検知', vuln: '脆弱性を探る通信', exploit: '攻撃コードに似た通信', crack: 'ログイン失敗が多発', phish: '不審なメールを受信',
  sqli: 'WebへのSQL文の混入', privesc: '権限の異常な昇格', creds: '認証情報への大量アクセス', exfil: '外部への大量送信', encrypt: 'ファイルの一斉書き換え',
};

export interface Result { stars: number; percent: number; looted: number; trace: number; caught: boolean }

export function resultOf(b: Battle): Result {
  // 追跡され切ったら、持ち帰れるものは何もない
  if (b.trace >= LIMIT) return { stars: 0, percent: 0, looted: 0, trace: b.trace, caught: true };
  const has = (x: string) => b.taken.includes(x);
  const data = (has('file') ? SHARE.file : 0) + (has('db') ? SHARE.db : has('sqli') ? SHARE.sqli : 0);
  const ransom = b.encrypted.length ? ((3 - b.defense.controls.backup) / 3) * 0.15 : 0;
  const inside = data > 0 || (['pc', 'file', 'admin', 'db'] as const).some((h) => b.access[h] > 0);
  const major = data >= 0.5;
  return {
    stars: (inside ? 1 : 0) + (major ? 1 : 0) + (major && b.trace < 50 ? 1 : 0),
    percent: Math.round(data * 100),
    looted: Math.min(1, data + ransom),
    trace: b.trace,
    caught: false,
  };
}

export function simulate(defense: Defense, tools: Tools, actions: Action[], seed = 1, options: Options = {}): Battle {
  const b = createBattle(defense, tools, seed, options);
  for (const a of actions) act(b, a);
  return b;
}
