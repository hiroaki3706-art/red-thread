// 情報の攻防戦。攻撃側と防御側が同時に動く。画面にも通信にも依存しない。
export type Side = 'attacker' | 'defender';
export type Speed = 'fast' | 'stealth';

export const DURATION = 180;
/** 被害がこれ以上なら攻撃側の勝ち */
export const WIN_DAMAGE = 50;
const SPEED_MB: Record<Speed, number> = { fast: 2.4, stealth: 0.9 };
const BRUTE_SECONDS = 20;
const OPEN_MAIL_SECONDS = 18;
const REVIVE_SECONDS = 10;
const PASSWORD_LOCK = 45;

export interface Secret { id: string; name: string; value: number; size: number; sent: number; encrypted: boolean }
export interface Mail { id: number; from: string; subject: string; body: string; attachment: string; evil: boolean; age: number }
export interface Implant { id: number; name: string; path: string; pid: number; running: boolean; dead: number; autorun: boolean; found: boolean; age: number }
/** 時間のかかる作業。片側につき同時に1つ */
export interface Task { name: 'brute' | 'scan' | 'persist' | 'rotate' | 'password' | 'encrypt' | 'antivirus'; left: number; target: string }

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

export const bruteSeconds = (d: Defense): number => BRUTE_SECONDS + d.auth * 6;
export const mailSeconds = (d: Defense): number => OPEN_MAIL_SECONDS + d.filter * 4;
export const scanSeconds = (d: Defense): number => 15 - d.antivirus * 3;
export const encryptSeconds = (d: Defense): number => 12 - d.encryption * 2;
export const blockSeconds = (d: Defense): number => 8 - d.firewall * 2;
/** 対策ソフトが自分で見つけるまでの秒数（未導入なら見つけない） */
export const autoDetectSeconds = (d: Defense): number | null => (d.antivirus ? 75 - d.antivirus * 15 : null);

/** 画面右下に出る通知 */
export interface Alert { id: number; side: Side; level: 'info' | 'warn' | 'danger'; title: string; text: string; win: string; time: number }

export interface Heist {
  defense: Defense;
  alerts: Alert[];
  time: number;
  secrets: Secret[];
  mails: Mail[];
  implant: Implant | null;
  /** 攻撃側の接続元。遮断されたら変える */
  ip: string;
  blocked: string[];
  scanned: boolean;
  online: boolean;
  transfer: { id: string; speed: Speed; seconds: number } | null;
  tasks: Record<Side, Task | null>;
  passwordLock: number;
  blockCooldown: number;
  /** 業務を止めた・壊したことによる損害 */
  penalty: number;
  log: string[];
  attackLog: string[];
  winner: Side | null;
  nextId: number;
}


export const DISGUISES = ['OneDriveSync.exe', 'chrome_update.exe', 'svch0st.exe'] as const;
export const LURES = [
  { from: 'billing@amaz0n-support.example', subject: '【重要】お支払いに失敗しました', attachment: '請求書.pdf.exe', body: 'お支払いを確認できませんでした。24時間以内に添付をご確認ください。' },
  { from: 'hr@c0mpany.example', subject: '賞与明細のお知らせ', attachment: '明細.xlsx.exe', body: '今期の賞与明細です。至急ご確認のうえ、本日中に返信してください。' },
  { from: 'it-desk@company-security.example', subject: 'パスワードの期限が切れます', attachment: '更新ツール.exe', body: 'パスワードが本日失効します。添付の更新ツールを実行してください。' },
] as const;
const NORMAL_MAILS = [
  { from: 'sato@company.example', subject: '明日の打ち合わせ', attachment: '議題.docx', body: '明日は10時から第2会議室です。議題を添付します。' },
  { from: 'hr@company.example', subject: '健康診断の日程', attachment: '日程表.pdf', body: '健康診断の日程が決まりました。各自ご確認ください。' },
  { from: 'billing@vendor.example', subject: '11月分の請求書', attachment: '請求書.pdf', body: 'いつもお世話になっております。今月分の請求書をお送りします。' },
];
export const LEGIT_PROCS = [
  { pid: 532, name: 'svchost.exe', path: 'C:\\Windows\\System32' },
  { pid: 812, name: 'MsMpEng.exe', path: 'C:\\ProgramData\\Microsoft' },
  { pid: 2210, name: 'OneDrive.exe', path: 'C:\\Program Files\\OneDrive' },
  { pid: 3104, name: 'chrome.exe', path: 'C:\\Program Files\\Google' },
  { pid: 4088, name: 'backup_agent.exe', path: 'C:\\Program Files\\BackupCo' },
];
export const LEGIT_LINKS = [
  { ip: '13.107.42.12', pid: 2210, note: 'OneDrive の同期' },
  { ip: '142.250.196.110', pid: 3104, note: 'ブラウザ' },
  { ip: '52.10.33.7', pid: 4088, note: 'バックアップ（大容量）' },
];

const ips = (n: number) => `${[203, 198, 45, 91][n % 4]}.${(n * 37) % 250}.${(n * 91) % 250}.${(n * 13) % 250 + 2}`;
const clock = (time: number) => `02:${String(47 + Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
const note = (h: Heist, text: string) => { h.log = [...h.log, `${clock(h.time)} ${text}`].slice(-40); };
const say = (h: Heist, text: string) => { h.attackLog = [...h.attackLog, text].slice(-40); };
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

export function createHeist(defense: Defense = NO_DEFENSE): Heist {
  const secret = (id: string, name: string, value: number, size: number): Secret => ({ id, name, value, size, sent: 0, encrypted: false });
  return applyDefense({
    defense: NO_DEFENSE,
    alerts: [],
    time: 0,
    secrets: [
      secret('customers', '顧客名簿.xlsx', 30, 48), secret('design', '新製品の設計図.pdf', 25, 60), secret('passwords', 'パスワード一覧.txt', 20, 8),
      secret('salary', '給与データ.csv', 15, 24), secret('mailbox', '社長のメール.pst', 10, 80),
    ],
    mails: NORMAL_MAILS.slice(0, 2).map((m, i) => ({ ...m, id: i + 1, evil: false, age: 0 })),
    implant: null, ip: ips(1), blocked: [], scanned: false, online: true, transfer: null,
    tasks: { attacker: null, defender: null }, passwordLock: 0, blockCooldown: 0, penalty: 0,
    log: ['02:47:00 監視を開始しました'], attackLog: ['target: NIGHT-PC', '侵入経路を選んでください。'], winner: null, nextId: 10,
  }, defense);
}

export const stolen = (h: Heist): number => h.secrets.reduce((sum, s) => sum + (s.value * s.sent) / s.size, 0);
export const damageOf = (h: Heist): number => Math.min(100, Math.round(stolen(h) + h.penalty));

export type Move =
  | { type: 'phish'; lure: number; disguise: number }
  | { type: 'brute'; disguise: number }
  | { type: 'scan' } | { type: 'persist' } | { type: 'rotate' } | { type: 'stop' }
  | { type: 'steal'; id: string; speed: Speed }
  | { type: 'trash'; mail: number }
  | { type: 'kill'; pid: number } | { type: 'unrun'; name: string } | { type: 'block'; ip: string }
  | { type: 'encrypt'; id: string } | { type: 'password' } | { type: 'antivirus' } | { type: 'quarantine' } | { type: 'network' };

export const sideOf = (move: Move): Side => (['phish', 'brute', 'scan', 'persist', 'rotate', 'stop', 'steal'].includes(move.type) ? 'attacker' : 'defender');

/** 攻撃側の通信が相手に届くか */
export const linked = (h: Heist): boolean => Boolean(h.implant?.running) && h.online && !h.blocked.includes(h.ip);

function implant(h: Heist, disguise: number): void {
  const name = DISGUISES[disguise] ?? DISGUISES[0];
  h.implant = { id: h.nextId++, name, path: 'C:\\Users\\night\\AppData\\Roaming', pid: 5000 + ((h.time * 37) % 4000), running: true, dead: 0, autorun: false, found: false, age: 0 };
  note(h, `プロセスの開始: ${h.implant.path}\\${name} (PID ${h.implant.pid})`);
  say(h, `[+] 足がかりを確保しました（${name}）。次は偵察です。`);
  alert(h, 'attacker', 'info', '侵入に成功', `${name} として動いています。次は偵察です。`, '操作');
}

/** 1つの操作を適用する。使えない操作は、理由を返して何もしない */
export function play(state: Heist, move: Move): { state: Heist; error: string } {
  const h: Heist = structuredClone(state);
  const side = sideOf(move);
  const no = (error: string) => ({ state, error });
  const work = (name: Task['name'], seconds: number, target = '') => {
    h.tasks[side] = { name, left: seconds, target };
    return { state: h, error: '' };
  };
  if (h.winner) return no('試合は終わりました。');
  const busy = h.tasks[side] !== null;

  switch (move.type) {
    case 'phish': {
      const lure = LURES[move.lure];
      if (!lure) return no('メールを選んでください。');
      if (h.implant?.running) return no('すでに侵入しています。');
      if (h.mails.some((m) => m.evil)) return no('前のメールがまだ開かれるのを待っています。');
      h.mails.push({ ...lure, id: h.nextId++, evil: true, age: 0 });
      // どのメールが偽物か分からないよう、普通のメールも届く
      h.mails.push({ ...NORMAL_MAILS[2], id: h.nextId++, evil: false, age: 0 });
      
      note(h, 'メールを受信しました (2件)');
      alert(h, 'defender', 'info', '新着メール 2件', '開く前に、送信元のアドレスと添付の拡張子を確認してください。', '受信トレイ');
      say(h, `$ mailer --to night@company.example --subject "${lure.subject}" --attach ${lure.attachment}`);
      say(h, `[*] 偽メールを送りました。開かれるまで約${mailSeconds(h.defense)}秒。添付は ${DISGUISES[move.disguise]} として動きます。`);
      h.implant = { id: -move.disguise - 1, name: '', path: '', pid: 0, running: false, dead: 0, autorun: false, found: false, age: 0 };
      return { state: h, error: '' };
    }
    case 'brute':
      if (busy) return no('別の作業の途中です。');
      if (h.implant?.running) return no('すでに侵入しています。');
      if (h.passwordLock > 0) return no('パスワードが変えられました。しばらく総当たりはできません。');
      if (!h.online || h.blocked.includes(h.ip)) return no('相手に接続できません。IPを変えるか、相手が通信を戻すのを待ってください。');
      say(h, `$ rdp-crack NIGHT-PC --user night --from ${h.ip}`);
      say(h, `[*] パスワードを総当たり中…（約${bruteSeconds(h.defense)}秒）`);
      return work('brute', bruteSeconds(h.defense), String(move.disguise));
    case 'scan':
      if (busy) return no('別の作業の途中です。');
      if (!linked(h)) return no('足がかりに接続できません。');
      say(h, '$ recon --list-files --user night');
      return work('scan', 5);
    case 'persist':
      if (busy) return no('別の作業の途中です。');
      if (!linked(h) || h.implant?.autorun) return no(h.implant?.autorun ? '登録済みです。' : '足がかりに接続できません。');
      say(h, `$ reg add HKCU\\...\\Run /v ${h.implant?.name}`);
      return work('persist', 8);
    case 'rotate':
      if (busy) return no('別の作業の途中です。');
      say(h, '$ proxy --rotate');
      return work('rotate', 7);
    case 'stop':
      h.transfer = null;
      say(h, '[*] 送信を中止しました。');
      return { state: h, error: '' };
    case 'steal': {
      const secret = h.secrets.find((s) => s.id === move.id);
      if (!secret || !h.scanned) return no('先に偵察してください。');
      if (!linked(h)) return no('足がかりに接続できません。');
      if (secret.sent >= secret.size) return no('そのファイルは盗み終わりました。');
      if (secret.encrypted) return no('暗号化されていて読めません。');
      h.transfer = { id: secret.id, speed: move.speed, seconds: 0 };
      say(h, `$ exfil "${secret.name}" --${move.speed === 'fast' ? 'fast' : 'slow'}`);
      say(h, `[>] 送信中（${move.speed === 'fast' ? '高速・相手に警告が出る' : '低速・目立たない'}）`);
      return { state: h, error: '' };
    }
    case 'trash': {
      const mail = h.mails.find((m) => m.id === move.mail);
      if (!mail) return no('そのメールはありません。');
      h.mails = h.mails.filter((m) => m.id !== mail.id);
      if (mail.evil) {
        if (h.implant && !h.implant.running && h.implant.id < 0) h.implant = null;
        say(h, '[!] 偽メールは削除されました。');
        note(h, '不審なメールを削除しました');
      } else {
        h.penalty += 3;
        note(h, `必要なメールを削除しました（損害 +3）：${mail.subject}`);
      }
      return { state: h, error: '' };
    }
    case 'kill': {
      if (h.implant?.running && h.implant.pid === move.pid) {
        h.implant.running = false;
        h.implant.dead = 0;
        h.transfer = null;
        h.tasks.attacker = null;
        note(h, `PID ${move.pid} を終了しました`);
        say(h, '[!] 足がかりのプロセスが終了されました。');
        alert(h, 'attacker', 'danger', 'プロセスが終了されました', h.implant.autorun ? 'まもなく自動起動で復帰します。' : '侵入し直してください。', '侵入');
        return { state: h, error: '' };
      }
      const proc = LEGIT_PROCS.find((p) => p.pid === move.pid);
      if (!proc) return no('そのプロセスはありません。');
      h.penalty += 6;
      note(h, `正規の ${proc.name} を終了しました。業務に支障（損害 +6）`);
      return { state: h, error: '' };
    }
    case 'unrun':
      if (h.implant?.autorun && h.implant.name === move.name) {
        h.implant.autorun = false;
        note(h, `自動起動 ${move.name} を削除しました`);
        say(h, '[!] 自動起動の登録が消されました。');
        alert(h, 'attacker', 'warn', '自動起動が消されました', '次に終了されると戻れません。', '操作');
        return { state: h, error: '' };
      }
      h.penalty += 4;
      note(h, `正規の自動起動 ${move.name} を削除しました（損害 +4）`);
      return { state: h, error: '' };
    case 'block': {
      if (h.blockCooldown > 0) return no(`ファイアウォールの反映中です（あと${h.blockCooldown}秒）。`);
      h.blocked.push(move.ip);
      h.blockCooldown = blockSeconds(h.defense);
      const legit = LEGIT_LINKS.find((l) => l.ip === move.ip);
      if (legit) {
        h.penalty += 6;
        note(h, `${legit.note} の通信を遮断しました。業務に支障（損害 +6）`);
      } else note(h, `${move.ip} を遮断しました`);
      if (move.ip === h.ip) {
        h.transfer = null;
        say(h, '[!] 接続元が遮断されました。IPを変えてください。');
        alert(h, 'attacker', 'danger', '接続が遮断されました', 'IPを変えると、また接続できます。', '操作');
      }
      return { state: h, error: '' };
    }
    case 'encrypt': {
      if (busy) return no('別の作業の途中です。');
      const secret = h.secrets.find((s) => s.id === move.id);
      if (!secret || secret.encrypted) return no('暗号化できません。');
      return work('encrypt', encryptSeconds(h.defense), secret.id);
    }
    case 'password':
      if (busy) return no('別の作業の途中です。');
      return work('password', 8);
    case 'antivirus':
      if (busy) return no('別の作業の途中です。');
      return work('antivirus', scanSeconds(h.defense));
    case 'quarantine':
      if (!h.implant?.found) return no('隔離できる脅威はありません。先にスキャンしてください。');
      note(h, `脅威を隔離しました: ${h.implant.name}`);
      say(h, '[!] ウイルス対策ソフトに駆除されました。');
      alert(h, 'attacker', 'danger', '駆除されました', 'もう一度、侵入からやり直しです。', '侵入');
      h.implant = null;
      h.transfer = null;
      h.tasks.attacker = null;
      return { state: h, error: '' };
    case 'network':
      h.online = !h.online;
      note(h, `ネットワークを${h.online ? '接続' : '切断'}しました`);
      if (!h.online) h.transfer = null;
      return { state: h, error: '' };
  }
}

function detect(h: Heist, i: Implant): void {
  i.found = true;
  note(h, `脅威を検出: PID ${i.pid} (${i.name})`);
  alert(h, 'defender', 'danger', '脅威が見つかりました', `${i.name}。「隔離して駆除」を押してください。`, '対策');
}

function finishTask(h: Heist, side: Side, task: Task): void {
  if (task.name === 'brute') {
    if (h.online && !h.blocked.includes(h.ip) && h.passwordLock === 0) {
      note(h, `ログオン成功 (ID 4624) 接続元 ${h.ip}`);
      alert(h, 'defender', 'danger', '見知らぬ場所からのサインイン', `接続元 ${h.ip}。何かが動き始めました。`, 'タスク マネージャー');
      implant(h, Number(task.target));
    } else say(h, '[x] 総当たりは失敗しました。');
  } else if (task.name === 'scan') {
    h.scanned = true;
    say(h, `[+] 偵察完了: ${h.secrets.map((s) => s.name).join(', ')}`);
  } else if (task.name === 'persist' && h.implant) {
    h.implant.autorun = true;
    note(h, `レジストリ Run に値が追加されました: ${h.implant.name}`);
    alert(h, 'defender', 'warn', '自動起動が追加されました', h.implant.name, '自動起動');
    say(h, '[+] 自動起動に登録しました。終了されても戻れます。');
  } else if (task.name === 'rotate') {
    h.ip = ips(h.nextId++);
    say(h, `[+] 接続元を ${h.ip} に変えました。`);
  } else if (task.name === 'password') {
    h.passwordLock = PASSWORD_LOCK;
    if (h.tasks.attacker?.name === 'brute') {
      h.tasks.attacker = null;
      say(h, '[x] パスワードが変更され、総当たりは失敗しました。偽メールなら入れます。');
    }
    note(h, 'パスワードを変更しました。総当たりを締め出します');
    alert(h, 'attacker', 'warn', '相手がパスワードを変えました', 'しばらく総当たりはできません。', '侵入');
  } else if (task.name === 'encrypt') {
    const secret = h.secrets.find((s) => s.id === task.target);
    if (!secret) return;
    secret.encrypted = true;
    if (h.transfer?.id === secret.id) {
      h.transfer = null;
      say(h, `[x] ${secret.name} が暗号化され、読めなくなりました。`);
      alert(h, 'attacker', 'warn', '暗号化されました', `${secret.name} はもう読めません。`, '標的のファイル');
    }
    note(h, `${secret.name} を暗号化しました`);
  } else if (task.name === 'antivirus') {
    if (h.implant?.pid) {
      detect(h, h.implant);
    } else note(h, 'ウイルススキャン: 何も見つかりません');
  }
  if (side === 'attacker' && task.name === 'persist' && !h.implant) say(h, '[x] 失敗しました。');
}

/** 1秒進める */
export function step(state: Heist): Heist {
  if (state.winner) return state;
  const h: Heist = structuredClone(state);
  h.time++;
  h.passwordLock = Math.max(0, h.passwordLock - 1);
  h.blockCooldown = Math.max(0, h.blockCooldown - 1);
  if (!h.online) h.penalty += 0.4;

  h.mails.forEach((m) => { m.age++; });
  const opened = h.mails.find((m) => m.evil && m.age >= mailSeconds(h.defense));
  if (opened) {
    h.mails = h.mails.filter((m) => m.id !== opened.id);
    note(h, `添付ファイル ${opened.attachment} が開かれました`);
    alert(h, 'defender', 'danger', '添付ファイルが実行されました', opened.attachment, 'タスク マネージャー');
    const disguise = h.implant && h.implant.id < 0 ? -h.implant.id - 1 : 0;
    implant(h, disguise);
  }

  if (h.tasks.attacker?.name === 'brute' && h.time % 3 === 0) {
    note(h, `ログオン失敗 (ID 4625) 接続元 ${h.ip}`);
    if (!h.alerts.some((a) => a.side === 'defender' && a.win === '対策' && h.time - a.time < 20)) {
      alert(h, 'defender', 'warn', 'サインインの失敗が続いています', '総当たりの可能性。「パスワード変更」で締め出せます。', '対策');
    }
  }
  (['attacker', 'defender'] as const).forEach((side) => {
    const task = h.tasks[side];
    if (!task) return;
    task.left--;
    if (task.left > 0) return;
    h.tasks[side] = null;
    finishTask(h, side, task);
  });

  const i = h.implant;
  if (i && !i.running && i.autorun) {
    i.dead++;
    if (i.dead >= REVIVE_SECONDS) {
      i.running = true;
      i.pid += 111;
      note(h, `プロセスの開始: ${i.path}\\${i.name} (PID ${i.pid})`);
      say(h, '[+] 自動起動で復帰しました。');
    }
  }

  const auto = autoDetectSeconds(h.defense);
  if (i?.running) {
    i.age++;
    if (auto !== null && !i.found && i.age >= auto) detect(h, i);
  }

  const t = h.transfer;
  const secret = t && h.secrets.find((s) => s.id === t.id);
  if (t && secret && linked(h)) {
    t.seconds++;
    secret.sent = Math.min(secret.size, secret.sent + SPEED_MB[t.speed] * (1 - h.defense.firewall * 0.1));
    if (t.speed === 'fast' && t.seconds === 4) {
      note(h, `警告: PID ${h.implant?.pid} が大量のデータを送信しています`);
      alert(h, 'defender', 'danger', '大量のデータが送信されています', `PID ${h.implant?.pid}。ネットワーク接続を確認してください。`, 'ネットワーク接続');
    }
    if (secret.sent >= secret.size) {
      h.transfer = null;
      say(h, `[+] ${secret.name} を盗みました！`);
      alert(h, 'attacker', 'info', '入手しました', secret.name, '標的のファイル');
    }
  }

  const all = h.secrets.every((s) => s.sent >= s.size || s.encrypted);
  if (h.time >= DURATION || damageOf(h) >= 100 || all) h.winner = damageOf(h) >= WIN_DAMAGE ? 'attacker' : 'defender';
  return h;
}

/** 通信で届いた状態を、形を確かめてから使う */
export function isHeist(value: unknown): value is Heist {
  if (typeof value !== 'object' || value === null) return false;
  const h = value as Partial<Heist>;
  return typeof h.time === 'number' && typeof h.ip === 'string' && Array.isArray(h.secrets) && Array.isArray(h.mails)
    && Array.isArray(h.log) && Array.isArray(h.attackLog) && Array.isArray(h.blocked) && typeof h.tasks === 'object'
    && Array.isArray(h.alerts) && typeof h.defense === 'object';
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
    case 'trash': return num(m.mail);
    case 'kill': return num(m.pid);
    case 'unrun': return str(m.name);
    case 'block': return str(m.ip);
    case 'encrypt': return str(m.id);
    case 'scan': case 'persist': case 'rotate': case 'stop': case 'password': case 'antivirus': case 'quarantine': case 'network': return true;
    default: return false;
  }
}
