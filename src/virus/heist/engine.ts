// 情報の攻防戦。攻撃側と防御側が同時に動く。画面にも通信にも依存しない。
import { DISGUISES, HIDDEN_USER, LEGIT_LINKS, LEGIT_PROCS, LURES, NOISE, NORMAL_MAILS, USERS, type MailText, type Proc } from './world';

export type Side = 'attacker' | 'defender';
export type Speed = 'fast' | 'stealth';

export const DURATION = 180;
/** 被害がこれ以上なら攻撃側の勝ち */
export const WIN_DAMAGE = 50;
export const SPEED_MB: Record<Speed, number> = { fast: 2.4, stealth: 0.9 };
const OPEN_MAIL_SECONDS = 18;
const REVIVE_SECONDS = 10;
const PASSWORD_LOCK = 40;
const MAIL_EVERY = 26;
const MAIL_MAX = 7;

export type DefenseId = 'filter' | 'auth' | 'antivirus' | 'firewall' | 'encryption';
/** 守る側のPCの対策レベル（0〜3） */
export type Defense = Record<DefenseId, number>;
export const DEFENSE_IDS: DefenseId[] = ['filter', 'auth', 'antivirus', 'firewall', 'encryption'];
export const MAX_DEFENSE = 3;
export const NO_DEFENSE: Defense = { filter: 0, auth: 0, antivirus: 0, firewall: 0, encryption: 0 };

/** 通信で届いた値は、範囲に丸めて使う */
export function asDefense(value: unknown): Defense {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<DefenseId, unknown>>;
  const level = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX_DEFENSE, Math.max(0, Math.floor(v))) : 0);
  return { filter: level(raw.filter), auth: level(raw.auth), antivirus: level(raw.antivirus), firewall: level(raw.firewall), encryption: level(raw.encryption) };
}

export const bruteSeconds = (d: Defense): number => 20 + d.auth * 6;
export const mailSeconds = (d: Defense): number => OPEN_MAIL_SECONDS + d.filter * 4;
export const scanSeconds = (d: Defense): number => 15 - d.antivirus * 3;
export const encryptSeconds = (d: Defense): number => 12 - d.encryption * 2;
export const blockSeconds = (d: Defense): number => 8 - d.firewall * 2;
/** 対策ソフトが自分で見つけるまでの秒数（未導入なら見つけない） */
export const autoDetectSeconds = (d: Defense): number | null => (d.antivirus ? 75 - d.antivirus * 15 : null);

export interface Secret { id: string; name: string; value: number; size: number; sent: number; encrypted: boolean; decoy: boolean; packed: boolean; checked: boolean }
export interface Mail extends MailText { id: number; evil: boolean; age: number }
export interface Implant extends Proc { running: boolean; dead: number; autorun: boolean; found: boolean; age: number }
export type TaskName =
  | 'brute' | 'scan' | 'persist' | 'rotate' | 'escalate' | 'account' | 'wipe' | 'keylog' | 'pack' | 'peek'
  | 'password' | 'encrypt' | 'antivirus' | 'inspect' | 'decoy';
/** 時間のかかる作業。片側につき同時に1つ */
export interface Task { name: TaskName; left: number; target: string }
/** 画面右下に出る通知 */
export interface Alert { id: number; side: Side; level: 'info' | 'warn' | 'danger'; title: string; text: string; win: string; time: number }

export interface Heist {
  /** 練習では時間切れがなく、添付も勝手に開かれない */
  tutorial: boolean;
  defense: Defense;
  time: number;
  secrets: Secret[];
  mails: Mail[];
  implant: Implant | null;
  /** 開かれるのを待っている偽メールが、どの姿で動くか */
  payload: number;
  /** 攻撃側の接続元。遮断されたら変える */
  ip: string;
  blocked: string[];
  scanned: boolean;
  online: boolean;
  admin: boolean;
  account: boolean;
  keylog: boolean;
  transfer: { id: string; speed: Speed; seconds: number } | null;
  tasks: Record<Side, Task | null>;
  /** 防御側が調べ終えたもの（p:PID / c:IP / m:番号） */
  inspected: string[];
  passwordLock: number;
  blockCooldown: number;
  /** 業務を止めた・壊したことによる損害 */
  penalty: number;
  log: string[];
  attackLog: string[];
  alerts: Alert[];
  winner: Side | null;
  nextId: number;
}

export const attackerIp = (n: number): string => `${[203, 198, 45, 91][n % 4]}.${(n * 37) % 250}.${(n * 91) % 250}.${(n * 13) % 250 + 2}`;
export const clock = (time: number): string => `02:${String(47 + Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
const note = (h: Heist, text: string) => { h.log = [...h.log, `${clock(h.time)} ${text}`].slice(-40); };
const say = (h: Heist, text: string) => { h.attackLog = [...h.attackLog, `${clock(h.time)} ${text}`].slice(-40); };
const alert = (h: Heist, side: Side, level: Alert['level'], title: string, text: string, win: string) => {
  h.alerts = [...h.alerts, { id: h.nextId++, side, level, title, text, win, time: h.time }].slice(-12);
};

/** 対戦の開始前に、守る側の対策を反映する */
export function applyDefense(state: Heist, defense: Defense): Heist {
  if (state.time > 0) return state;
  // 暗号化が最大なら、パスワード一覧は最初から保護されている
  const secrets = state.secrets.map((s) => (s.id === 'passwords' ? { ...s, encrypted: defense.encryption >= MAX_DEFENSE } : s));
  return { ...state, defense, secrets };
}

const newSecret = (id: string, name: string, value: number, size: number, decoy = false): Secret =>
  ({ id, name, value, size, sent: 0, encrypted: false, decoy, packed: false, checked: false });

export function createHeist(defense: Defense = NO_DEFENSE, tutorial = false): Heist {
  return applyDefense({
    tutorial,
    defense: NO_DEFENSE,
    time: 0,
    secrets: [
      newSecret('customers', '顧客名簿.xlsx', 30, 48), newSecret('design', '新製品の設計図.pdf', 25, 60), newSecret('passwords', 'パスワード一覧.txt', 20, 8),
      newSecret('salary', '給与データ.csv', 15, 24), newSecret('mailbox', '社長のメール.pst', 10, 80),
    ],
    mails: [NORMAL_MAILS[0], NORMAL_MAILS[1]].map((m, i) => ({ ...m, id: i + 1, evil: false, age: 0 })),
    implant: null, payload: 0, ip: attackerIp(1), blocked: [], scanned: false, online: true, admin: false, account: false, keylog: false,
    transfer: null, tasks: { attacker: null, defender: null }, inspected: [], passwordLock: 0, blockCooldown: 0, penalty: 0,
    log: ['02:47:00 監査を開始しました'], attackLog: ['target: NIGHT-PC'], alerts: [], winner: null, nextId: 10,
  }, defense);
}

const real = (h: Heist) => h.secrets.filter((s) => !s.decoy);
export const stolen = (h: Heist): number => real(h).reduce((sum, s) => sum + (s.value * s.sent) / s.size, 0);
export const damageOf = (h: Heist): number => Math.min(100, Math.round(stolen(h) + h.penalty));
/** 攻撃側から見た戦果。囮をつかんでいても、終わるまで分からない */
export const lootOf = (h: Heist): number => Math.min(100, Math.round(h.secrets.reduce((sum, s) => sum + (s.value * s.sent) / s.size, 0) + h.penalty));

export const usersOf = (h: Heist) => (h.account ? [...USERS, HIDDEN_USER] : USERS);
export const procsOf = (h: Heist): Proc[] => [...LEGIT_PROCS, ...(h.implant?.running ? [h.implant] : [])].sort((a, b) => a.name.localeCompare(b.name));

/** 攻撃側の通信が相手に届くか */
export const linked = (h: Heist): boolean => Boolean(h.implant?.running) && h.online && !h.blocked.includes(h.ip);
export const connected = (h: Heist): boolean => h.online && !h.blocked.includes(h.ip);

export type Move =
  | { type: 'phish'; lure: number; disguise: number }
  | { type: 'brute'; disguise: number }
  | { type: 'scan' } | { type: 'persist' } | { type: 'rotate' } | { type: 'stop' }
  | { type: 'escalate' } | { type: 'account' } | { type: 'wipe' } | { type: 'keylog' }
  | { type: 'pack'; id: string } | { type: 'peek'; id: string }
  | { type: 'steal'; id: string; speed: Speed }
  | { type: 'inspect'; target: string }
  | { type: 'trash'; mail: number }
  | { type: 'kill'; pid: number } | { type: 'unrun'; name: string } | { type: 'block'; ip: string } | { type: 'deluser'; name: string }
  | { type: 'encrypt'; id: string } | { type: 'decoy' } | { type: 'password' } | { type: 'antivirus' } | { type: 'quarantine' } | { type: 'network' };

const ATTACKS = ['phish', 'brute', 'scan', 'persist', 'rotate', 'stop', 'escalate', 'account', 'wipe', 'keylog', 'pack', 'peek', 'steal'];
export const sideOf = (move: Move): Side => (ATTACKS.includes(move.type) ? 'attacker' : 'defender');

function intrude(h: Heist, disguise: number, parent: string): void {
  const look = DISGUISES[disguise] ?? DISGUISES[0];
  h.implant = {
    ...look, pid: 1000 + ((h.time * 137 + 1900) % 6000), signer: '署名なし', parent, born: clock(h.time).slice(0, 5), hash: '登録なし',
    running: true, dead: 0, autorun: false, found: false, age: 0,
  };
  note(h, `プロセスの開始: ${look.path}\\${look.name} (PID ${h.implant.pid})`);
  say(h, `[+] 足がかりを確保（${look.name}）`);
}

/** 通信の記録。対策を入れた分だけ、守る側にも知らせが届く */
function signedIn(h: Heist): void {
  note(h, `ログオン成功 (ID 4624) 接続元 ${h.ip}`);
  if (h.defense.auth >= 1) alert(h, 'defender', 'warn', 'いつもと違う場所からのサインイン', `接続元 ${h.ip}`, 'イベント ビューアー');
}

/** 1つの操作を適用する。使えない操作は、理由を返して何もしない */
export function play(state: Heist, move: Move): { state: Heist; error: string } {
  const h: Heist = structuredClone(state);
  const side = sideOf(move);
  const no = (error: string) => ({ state, error });
  const done = () => ({ state: h, error: '' });
  const work = (name: TaskName, seconds: number, target = '', command = '') => {
    if (h.tasks[side]) return no('別の作業の途中です。');
    h.tasks[side] = { name, left: seconds, target };
    if (command) say(h, `$ ${command}`);
    return done();
  };
  const foothold = () => (linked(h) ? '' : '足がかりに接続できません。');
  const secretOf = (id: string) => h.secrets.find((s) => s.id === id);
  if (h.winner) return no('試合は終わりました。');

  switch (move.type) {
    case 'phish': {
      const lure = LURES[move.lure];
      if (!lure) return no('メールを選んでください。');
      if (h.implant?.running) return no('すでに侵入しています。');
      if (h.mails.some((m) => m.evil)) return no('前のメールがまだ開かれるのを待っています。');
      h.payload = move.disguise;
      // どれが偽物か分からないよう、同時に普通のメールも届く
      h.mails.push({ ...NORMAL_MAILS[2 + (h.nextId % (NORMAL_MAILS.length - 2))], id: h.nextId++, evil: false, age: 0 });
      h.mails.push({ ...lure, id: h.nextId++, evil: true, age: 0 });
      note(h, 'メールを受信しました');
      alert(h, 'defender', 'info', '新着メール', '2件のメールが届きました', '受信トレイ');
      say(h, `$ mailer --from "${lure.from}" --attach "${lure.real}"`);
      return done();
    }
    case 'brute':
      if (h.implant?.running) return no('すでに侵入しています。');
      if (!connected(h)) return no('相手に接続できません。IPを変えるか、相手が通信を戻すのを待ってください。');
      if (h.account) return work('brute', 5, String(move.disguise), `rdp --user support_svc --from ${h.ip}`);
      if (h.passwordLock > 0) return no('パスワードが変えられました。しばらく総当たりはできません。');
      return work('brute', bruteSeconds(h.defense), String(move.disguise), `rdp-crack --user night --from ${h.ip}`);
    case 'scan': return foothold() ? no(foothold()) : work('scan', 5, '', 'recon --files');
    case 'persist':
      if (h.implant?.autorun) return no('登録済みです。');
      return foothold() ? no(foothold()) : work('persist', 8, '', `reg add HKCU\\...\\Run /v ${h.implant?.name}`);
    case 'rotate': return work('rotate', 7, '', 'proxy --rotate');
    case 'escalate':
      if (h.admin) return no('すでに管理者権限があります。');
      return foothold() ? no(foothold()) : work('escalate', 10, '', 'exploit --elevate');
    case 'account':
      if (!h.admin) return no('管理者権限が必要です。先に権限昇格をしてください。');
      if (h.account) return no('もう作ってあります。');
      return foothold() ? no(foothold()) : work('account', 6, '', 'net user support_svc ******** /add');
    case 'wipe':
      if (!h.admin) return no('管理者権限が必要です。先に権限昇格をしてください。');
      return foothold() ? no(foothold()) : work('wipe', 6, '', 'wevtutil cl Security');
    case 'keylog':
      if (h.keylog) return no('もう鍵を手に入れています。');
      return foothold() ? no(foothold()) : work('keylog', 18, '', 'keylog --start');
    case 'pack':
    case 'peek': {
      const secret = secretOf(move.id);
      if (!secret || !h.scanned) return no('先に偵察してください。');
      if (move.type === 'pack' && (secret.packed || secret.sent >= secret.size)) return no('これ以上は圧縮できません。');
      if (move.type === 'peek' && secret.checked) return no('中身は確認済みです。');
      return foothold() ? no(foothold()) : work(move.type, move.type === 'pack' ? 6 : 4, secret.id, `${move.type === 'pack' ? '7z a' : 'type'} "${secret.name}"`);
    }
    case 'stop':
      h.transfer = null;
      say(h, '[*] 送信を中止');
      return done();
    case 'steal': {
      const secret = secretOf(move.id);
      if (!secret || !h.scanned) return no('先に偵察してください。');
      if (!linked(h)) return no('足がかりに接続できません。');
      if (secret.sent >= secret.size) return no('そのファイルは盗み終わりました。');
      if (secret.encrypted && !h.keylog) return no('暗号化されています。キー記録で鍵を盗めば読めます。');
      h.transfer = { id: secret.id, speed: move.speed, seconds: 0 };
      say(h, `$ exfil "${secret.name}" --${move.speed === 'fast' ? 'fast' : 'slow'}`);
      return done();
    }
    case 'inspect': {
      if (h.inspected.includes(move.target)) return no('調査済みです。');
      return work('inspect', 3, move.target);
    }
    case 'trash': {
      const mail = h.mails.find((m) => m.id === move.mail);
      if (!mail) return no('そのメールはありません。');
      h.mails = h.mails.filter((m) => m.id !== mail.id);
      if (mail.evil) {
        say(h, '[!] 偽メールは削除されました');
        note(h, 'メールを削除しました');
      } else {
        h.penalty += 3;
        note(h, `必要なメールを削除しました（業務の損害）：${mail.subject}`);
      }
      return done();
    }
    case 'kill': {
      if (h.implant?.running && h.implant.pid === move.pid) {
        h.implant.running = false;
        h.implant.dead = 0;
        h.transfer = null;
        h.tasks.attacker = null;
        note(h, `PID ${move.pid} を終了しました`);
        say(h, '[!] 足がかりのプロセスが終了されました');
        alert(h, 'attacker', 'danger', 'プロセスが終了されました', h.implant.autorun ? 'まもなく自動起動で復帰します。' : '侵入し直してください。', '侵入');
        return done();
      }
      const proc = LEGIT_PROCS.find((p) => p.pid === move.pid);
      if (!proc) return no('そのプロセスはありません。');
      h.penalty += 6;
      note(h, `正規の ${proc.name} を終了しました（業務の損害）`);
      return done();
    }
    case 'unrun':
      if (h.implant?.autorun && h.implant.name === move.name) {
        h.implant.autorun = false;
        note(h, `自動起動 ${move.name} を削除しました`);
        say(h, '[!] 自動起動の登録が消されました');
        return done();
      }
      h.penalty += 4;
      note(h, `正規の自動起動 ${move.name} を削除しました（業務の損害）`);
      return done();
    case 'deluser':
      if (h.account && move.name === HIDDEN_USER.name) {
        h.account = false;
        note(h, `アカウント ${move.name} を削除しました`);
        say(h, '[!] 作ったアカウントが削除されました');
        return done();
      }
      if (!USERS.some((u) => u.name === move.name) || move.name === 'night') return no('そのアカウントは削除できません。');
      h.penalty += 5;
      note(h, `正規のアカウント ${move.name} を削除しました（業務の損害）`);
      return done();
    case 'block': {
      if (h.blockCooldown > 0) return no(`ファイアウォールの反映中です（あと${h.blockCooldown}秒）。`);
      h.blocked.push(move.ip);
      h.blockCooldown = blockSeconds(h.defense);
      const legit = LEGIT_LINKS.find((l) => l.ip === move.ip);
      if (legit) {
        h.penalty += 6;
        note(h, `${legit.owner} の通信を遮断しました（業務の損害）`);
      } else note(h, `${move.ip} を遮断しました`);
      if (move.ip === h.ip) {
        h.transfer = null;
        say(h, '[!] 接続元が遮断されました');
        alert(h, 'attacker', 'danger', '接続が遮断されました', 'IPを変えると、また接続できます。', '操作');
      }
      return done();
    }
    case 'encrypt': {
      const secret = secretOf(move.id);
      if (!secret || secret.encrypted || secret.decoy) return no('暗号化できません。');
      return work('encrypt', encryptSeconds(h.defense), secret.id);
    }
    case 'decoy':
      if (h.secrets.some((s) => s.decoy)) return no('囮は1つまでです。');
      return work('decoy', 8);
    case 'password': return work('password', 8);
    case 'antivirus': return work('antivirus', scanSeconds(h.defense));
    case 'quarantine':
      if (!h.implant?.found) return no('隔離できる脅威はありません。先にスキャンしてください。');
      note(h, `脅威を隔離しました: ${h.implant.name}`);
      say(h, '[!] 対策ソフトに駆除されました');
      alert(h, 'attacker', 'danger', '駆除されました', 'もう一度、侵入からやり直しです。', '侵入');
      h.implant = null;
      h.transfer = null;
      h.tasks.attacker = null;
      return done();
    case 'network':
      h.online = !h.online;
      note(h, `ネットワークを${h.online ? '接続' : '切断'}しました`);
      if (!h.online) h.transfer = null;
      return done();
  }
}

function detect(h: Heist, i: Implant): void {
  i.found = true;
  note(h, `脅威を検出: PID ${i.pid} (${i.name})`);
  alert(h, 'defender', 'danger', '脅威が見つかりました', `${i.name}。「隔離して駆除」で消せます。`, '対策');
}

function finishTask(h: Heist, task: Task): void {
  const secret = h.secrets.find((s) => s.id === task.target);
  switch (task.name) {
    case 'brute':
      if (connected(h) && (h.account || h.passwordLock === 0)) {
        signedIn(h);
        intrude(h, Number(task.target), 'rdpclip.exe');
      } else say(h, '[x] ログインに失敗');
      return;
    case 'scan':
      h.scanned = true;
      say(h, `[+] ${h.secrets.length}件の重要そうなファイルを発見`);
      return;
    case 'persist':
      if (!h.implant) return;
      h.implant.autorun = true;
      note(h, `レジストリ Run に値が追加されました: ${h.implant.name}`);
      say(h, '[+] 自動起動に登録');
      return;
    case 'rotate':
      h.ip = attackerIp(h.nextId++);
      say(h, `[+] 接続元を ${h.ip} に変更`);
      return;
    case 'escalate':
      h.admin = true;
      note(h, '特権が割り当てられました (ID 4672)');
      say(h, '[+] 管理者権限を取得');
      return;
    case 'account':
      h.account = true;
      note(h, `アカウントが作成されました (ID 4720): ${HIDDEN_USER.name}`);
      say(h, '[+] 隠しアカウントを作成。次からは静かに入れます');
      return;
    case 'wipe':
      h.log = [`${clock(h.time)} 監査ログが消去されました (ID 1102)`];
      say(h, '[+] イベントログを消去');
      return;
    case 'keylog':
      h.keylog = true;
      say(h, '[+] 入力を記録し、暗号化の鍵を入手');
      return;
    case 'pack':
      if (!secret || secret.packed) return;
      secret.size /= 2;
      secret.sent /= 2;
      secret.packed = true;
      note(h, `ファイルが作成されました: C:\\Users\\night\\AppData\\Local\\Temp\\${secret.id}.7z`);
      say(h, `[+] ${secret.name} を圧縮（送る量が半分）`);
      return;
    case 'peek':
      if (!secret) return;
      secret.checked = true;
      say(h, secret.decoy ? `[!] ${secret.name} の中身はでたらめ。囮です` : `[+] ${secret.name} は本物`);
      return;
    case 'password':
      h.passwordLock = PASSWORD_LOCK;
      h.keylog = false;
      if (h.tasks.attacker?.name === 'brute' && !h.account) {
        h.tasks.attacker = null;
        say(h, '[x] パスワードが変更され、総当たりは失敗');
      }
      note(h, 'パスワードを変更しました');
      return;
    case 'encrypt':
      if (!secret) return;
      secret.encrypted = true;
      if (h.transfer?.id === secret.id && !h.keylog) {
        h.transfer = null;
        say(h, `[x] ${secret.name} が暗号化され、読めなくなった`);
        alert(h, 'attacker', 'warn', '暗号化されました', `${secret.name}。キー記録で鍵を盗めば読めます。`, '標的のファイル');
      }
      note(h, `${secret.name} を暗号化しました`);
      return;
    case 'decoy':
      // 本物の並びに紛れ込ませる
      h.secrets.splice(1 + (h.nextId++ % 4), 0, newSecret('decoy', '役員報酬一覧.xlsx', 35, 30, true));
      note(h, '囮ファイルを置きました');
      return;
    case 'antivirus':
      if (h.implant?.running) detect(h, h.implant);
      else note(h, 'ウイルススキャン: 実行中の脅威はありません');
      return;
    case 'inspect':
      h.inspected.push(task.target);
      return;
  }
}

/** 仕事中の普通の出来事を足す */
function daily(h: Heist): void {
  NOISE.filter(([at]) => at === h.time).forEach(([, text]) => note(h, text));
  if (h.time % MAIL_EVERY !== 0) return;
  h.mails.push({ ...NORMAL_MAILS[(h.time / MAIL_EVERY + 1) % NORMAL_MAILS.length], id: h.nextId++, evil: false, age: 0 });
  alert(h, 'defender', 'info', '新着メール', '1件のメールが届きました', '受信トレイ');
  // 古い普通のメールから流れていく
  while (h.mails.length > MAIL_MAX) h.mails.splice(h.mails.findIndex((m) => !m.evil), 1);
}

/** 1秒進める */
export function step(state: Heist): Heist {
  if (state.winner) return state;
  const h: Heist = structuredClone(state);
  h.time++;
  h.passwordLock = Math.max(0, h.passwordLock - 1);
  h.blockCooldown = Math.max(0, h.blockCooldown - 1);
  if (!h.online && !h.tutorial) h.penalty += 0.4;
  if (!h.tutorial) daily(h);

  h.mails.forEach((m) => { m.age++; });
  const opened = h.tutorial && h.mails.some((m) => m.evil && !h.inspected.includes('tutorial:open'))
    ? undefined : h.mails.find((m) => m.evil && m.age >= mailSeconds(h.defense));
  if (opened) {
    h.mails = h.mails.filter((m) => m.id !== opened.id);
    note(h, `添付ファイルが開かれました: ${opened.attachment}`);
    if (h.defense.filter >= 2) alert(h, 'defender', 'warn', '危険な可能性のある添付が開かれました', opened.real, 'タスク マネージャー');
    if (!h.implant?.running) intrude(h, h.payload, 'outlook.exe');
  }

  if (h.tasks.attacker?.name === 'brute' && !h.account && h.time % 3 === 0) note(h, `ログオン失敗 (ID 4625) 接続元 ${h.ip}`);
  (['attacker', 'defender'] as const).forEach((side) => {
    const task = h.tasks[side];
    if (!task) return;
    task.left--;
    if (task.left > 0) return;
    h.tasks[side] = null;
    finishTask(h, task);
  });

  const i = h.implant;
  if (i && !i.running && i.autorun) {
    i.dead++;
    if (i.dead >= REVIVE_SECONDS) {
      i.running = true;
      i.pid += 111;
      i.born = clock(h.time).slice(0, 5);
      note(h, `プロセスの開始: ${i.path}\\${i.name} (PID ${i.pid})`);
      say(h, '[+] 自動起動で復帰');
    }
  }
  const auto = autoDetectSeconds(h.defense);
  if (i?.running) {
    i.age++;
    if (auto !== null && !i.found && i.age >= auto) detect(h, i);
  }

  send(h);
  if (!h.tutorial && h.time >= DURATION) h.winner = damageOf(h) >= WIN_DAMAGE ? 'attacker' : 'defender';
  return h;
}

/** ファイルの持ち出しを1秒ぶん進める */
function send(h: Heist): void {
  const t = h.transfer;
  const secret = t && h.secrets.find((s) => s.id === t.id);
  if (!t || !secret || !linked(h)) return;
  t.seconds++;
  const before = secret.sent;
  secret.sent = Math.min(secret.size, secret.sent + SPEED_MB[t.speed] * (1 - h.defense.firewall * 0.1));
  const noisy = (t.speed === 'fast' && t.seconds === 4 && h.defense.firewall >= 1) || (t.seconds === 20 && h.defense.firewall >= 2);
  if (noisy) alert(h, 'defender', 'warn', '外への通信が増えています', `接続先 ${h.ip}`, 'ネットワーク接続');
  if (secret.decoy && before < secret.size / 2 && secret.sent >= secret.size / 2 && h.implant) {
    note(h, `囮ファイルが外へ送られています: PID ${h.implant.pid} → ${h.ip}`);
    alert(h, 'defender', 'danger', '囮ファイルに触れた者がいます', `PID ${h.implant.pid}（接続先 ${h.ip}）`, 'タスク マネージャー');
    h.implant.found = true;
  }
  if (secret.sent >= secret.size) {
    h.transfer = null;
    say(h, `[+] ${secret.name} の持ち出し完了`);
    alert(h, 'attacker', 'info', '入手しました', secret.name, '標的のファイル');
  }
}

/** 通信で届いた状態を、形を確かめてから使う */
export function isHeist(value: unknown): value is Heist {
  if (typeof value !== 'object' || value === null) return false;
  const h = value as Partial<Heist>;
  const arrays = [h.secrets, h.mails, h.log, h.attackLog, h.blocked, h.alerts, h.inspected].every(Array.isArray);
  return arrays && typeof h.time === 'number' && typeof h.ip === 'string' && typeof h.tasks === 'object' && typeof h.defense === 'object';
}

export function isMove(value: unknown): value is Move {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  const num = (v: unknown) => Number.isInteger(v);
  const str = (v: unknown) => typeof v === 'string' && v.length <= 60;
  switch (m.type) {
    case 'phish': return num(m.lure) && num(m.disguise);
    case 'brute': return num(m.disguise);
    case 'steal': return str(m.id) && (m.speed === 'fast' || m.speed === 'stealth');
    case 'pack': case 'peek': case 'encrypt': return str(m.id);
    case 'inspect': return str(m.target);
    case 'trash': return num(m.mail);
    case 'kill': return num(m.pid);
    case 'unrun': case 'deluser': return str(m.name);
    case 'block': return str(m.ip);
    case 'scan': case 'persist': case 'rotate': case 'stop': case 'escalate': case 'account': case 'wipe': case 'keylog':
    case 'password': case 'antivirus': case 'quarantine': case 'network': case 'decoy': return true;
    default: return false;
  }
}
