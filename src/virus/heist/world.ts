// 攻防戦の舞台になるPC。正規のプロセス・通信・メール・記録は、ウイルスを紛れ込ませるためにある。
export interface Proc { pid: number; name: string; path: string; signer: string; parent: string; born: string; hash: string }
export interface Link { ip: string; pid: number; owner: string; country: string; mbps: number }
export interface MailText { from: string; address: string; server: string; subject: string; body: string; attachment: string; real: string }

const known = '安全（多数の利用実績）';
const proc = (pid: number, name: string, path: string, signer: string, parent: string, born = '08:58', hash = known): Proc =>
  ({ pid, name, path, signer, parent, born, hash });

// AppData で動くものや署名のないものもある。場所や名前だけでは決められない
export const LEGIT_PROCS: Proc[] = [
  proc(532, 'svchost.exe', 'C:\\Windows\\System32', 'Microsoft Windows', 'services.exe'),
  proc(812, 'MsMpEng.exe', 'C:\\ProgramData\\Microsoft', 'Microsoft Corporation', 'services.exe'),
  proc(1204, 'explorer.exe', 'C:\\Windows', 'Microsoft Windows', 'userinit.exe'),
  proc(2210, 'OneDrive.exe', 'C:\\Users\\night\\AppData\\Local', 'Microsoft Corporation', 'explorer.exe'),
  proc(2688, 'Teams.exe', 'C:\\Users\\night\\AppData\\Local', 'Microsoft Corporation', 'explorer.exe'),
  proc(3104, 'chrome.exe', 'C:\\Program Files\\Google', 'Google LLC', 'explorer.exe'),
  proc(3572, 'Zoom.exe', 'C:\\Users\\night\\AppData\\Roaming', 'Zoom Video Communications', 'explorer.exe'),
  proc(4088, 'backup_agent.exe', 'C:\\Program Files\\BackupCo', 'BackupCo Inc.', 'services.exe'),
  proc(4416, 'inventory.exe', 'C:\\ProgramData\\NightTools', '署名なし（社内ツール）', 'services.exe', '08:58', '登録なし'),
  proc(7040, 'GoogleUpdate.exe', 'C:\\Users\\night\\AppData\\Local\\Temp', 'Google LLC', 'svchost.exe', '02:40'),
];

export const LEGIT_LINKS: Link[] = [
  { ip: '13.107.42.12', pid: 2210, owner: 'Microsoft（OneDrive）', country: '日本', mbps: 0.2 },
  { ip: '52.113.194.8', pid: 2688, owner: 'Microsoft（Teams）', country: '日本', mbps: 0.1 },
  { ip: '142.250.196.110', pid: 3104, owner: 'Google', country: '日本', mbps: 0.3 },
  { ip: '170.114.52.4', pid: 3572, owner: 'Zoom', country: 'アメリカ', mbps: 0.1 },
  { ip: '52.10.33.7', pid: 4088, owner: 'BackupCo（夜間バックアップ）', country: 'アメリカ', mbps: 3 },
];

/** 化け方。名前と置き場所は本物らしいが、署名と親プロセスでぼろが出る */
export const DISGUISES = [
  { name: 'OneDriveSync.exe', path: 'C:\\Users\\night\\AppData\\Local' },
  { name: 'TeamsUpdater.exe', path: 'C:\\Users\\night\\AppData\\Local' },
  { name: 'GoogleUpdateCore.exe', path: 'C:\\Users\\night\\AppData\\Local\\Temp' },
  { name: 'inventory_sync.exe', path: 'C:\\ProgramData\\NightTools' },
] as const;

const mail = (from: string, address: string, server: string, subject: string, body: string, attachment: string, real = attachment): MailText =>
  ({ from, address, server, subject, body, attachment, real });

export const LURES: MailText[] = [
  mail('Amazon サポート', 'billing@amaz0n-support.example', 'mail.vps-77.example（国外）', 'お支払いを確認できませんでした', '24時間以内に添付の明細をご確認ください。', '請求明細_1227.pdf', '請求明細_1227.pdf.exe'),
  mail('人事部', 'hr@c0mpany.example', 'smtp.c0mpany.example（国外）', '賞与明細のお知らせ', '今期の賞与明細です。本日中にご確認ください。', '賞与明細.xlsx', '賞与明細.xlsx.scr'),
  mail('IT部門', 'it-desk@company-security.example', 'relay.company-security.example（国外）', 'VPN設定の更新', '本日中に更新しないと社外から接続できなくなります。', 'VPN更新.zip', 'VPN更新.zip（中身: setup.exe）'),
];

const inside = (from: string, address: string, subject: string, body: string, attachment: string) =>
  mail(from, address, 'mx.company.example（社内）', subject, body, attachment);

/** 仕事中に届く普通のメール。急かすものや zip も混ざる */
export const NORMAL_MAILS: MailText[] = [
  inside('佐藤', 'sato@company.example', '明日の打ち合わせ', '10時から第2会議室です。議題を添付します。', '議題.docx'),
  inside('人事部', 'hr@company.example', '健康診断の日程', '日程が決まりました。ご確認ください。', '日程表.pdf'),
  mail('取引先 経理', 'billing@vendor.example', 'mx.vendor.example（日本）', '11月分の請求書', 'いつもお世話になっております。今月分をお送りします。', '請求書.pdf'),
  inside('IT部門', 'it-desk@company.example', 'VPN設定ファイル', '至急、今週中に入れ替えをお願いします。', 'VPN設定.zip'),
  inside('鈴木', 'suzuki@company.example', 'Re: 見積もりの件', '修正版です。急ぎで確認してもらえますか。', '見積_v3.xlsx'),
  mail('Amazon', 'order@amazon.example', 'smtp.amazon.example（日本）', 'ご注文の発送', 'ご注文の商品を発送しました。', '領収書.pdf'),
];

/** 何もなくても流れる記録。[秒, 内容] */
export const NOISE: [number, string][] = [
  [6, 'サービス開始: BackupCo Agent'], [13, 'ログオン成功 (ID 4624) 接続元 10.0.0.5（社内）'], [27, 'タスク実行: GoogleUpdateTaskMachine'],
  [34, 'ログオン失敗 (ID 4625) 接続元 10.0.0.12（社内）'], [39, 'ログオン成功 (ID 4624) 接続元 10.0.0.12（社内）'],
  [52, 'プロセスの開始: C:\\Program Files\\Google\\chrome.exe (PID 3104)'], [68, 'Windows Update: 更新プログラムを確認しました'],
  [83, 'ログオン成功 (ID 4624) 接続元 10.0.0.5（社内）'], [97, 'タスク実行: OneDrive Standalone Update'],
  [112, 'サービス開始: Windows Search'], [131, 'ログオン失敗 (ID 4625) 接続元 10.0.0.31（社内）'], [149, 'プロセスの開始: C:\\Users\\night\\AppData\\Local\\Teams.exe (PID 2688)'], [164, 'タスク実行: バックアップ検証'],
];

export const USERS = [
  { name: 'night', note: '利用者本人', born: '2023/04/01' },
  { name: 'Administrator', note: '組み込み（無効）', born: '2023/04/01' },
  { name: 'backup_svc', note: 'バックアップ用', born: '2024/10/12' },
];
export const HIDDEN_USER = { name: 'support_svc', note: '説明なし', born: '今日 02:47' };
