// ネットワークの構成、守りの対策、攻撃ツールの一覧。
export const MAX_LEVEL = 3;

export const HOST_IDS = ['web', 'mail', 'vpn', 'pc', 'file', 'admin', 'db', 'decoy'] as const;
export type HostId = (typeof HOST_IDS)[number];
/** 守りを強化できる機器(おとりは対象外) */
export const REAL_HOSTS = HOST_IDS.filter((h) => h !== 'decoy') as Exclude<HostId, 'decoy'>[];
export type RealHost = (typeof REAL_HOSTS)[number];

export interface Host {
  name: string;
  domain: string;
  ip: string;
  os: string;
  ports: string[];
  role: string;
}

export const HOSTS: Record<HostId, Host> = {
  web: { name: 'Webサーバー', domain: 'www.corp.example', ip: '203.0.113.10', os: 'Linux', ports: ['22/ssh', '443/https'], role: '会社のホームページと会員向けアプリ。外から誰でも届く' },
  mail: { name: 'メールサーバー', domain: 'mail.corp.example', ip: '203.0.113.25', os: 'Linux', ports: ['25/smtp', '993/imaps'], role: '社内外のメールを中継する。外から届く' },
  vpn: { name: 'VPN装置', domain: 'vpn.corp.example', ip: '203.0.113.44', os: '専用OS', ports: ['443/sslvpn'], role: '在宅勤務の入口。突破されると社内に直接入れる' },
  pc: { name: '社員PC', domain: 'ws-014.corp.local', ip: '10.0.1.14', os: 'Windows', ports: ['445/smb', '3389/rdp'], role: 'メールを開く人がいる。だまされやすい入口' },
  file: { name: 'ファイルサーバー', domain: 'files.corp.local', ip: '10.0.2.8', os: 'Windows Server', ports: ['22/ssh', '445/smb'], role: '社内の書類を保管。持ち出されると情報漏えい' },
  admin: { name: '管理者PC', domain: 'ws-admin.corp.local', ip: '10.0.3.2', os: 'Windows', ports: ['22/ssh', '3389/rdp'], role: '全体を管理する権限を持つ' },
  db: { name: '顧客データベース', domain: 'db01.corp.local', ip: '10.0.4.5', os: 'Linux', ports: ['22/ssh', '5432/sql'], role: '一番守るべき顧客情報がある' },
  decoy: { name: '旧バックアップ', domain: 'bak-old.corp.local', ip: '10.0.2.99', os: 'Windows Server 2008', ports: ['21/ftp', '445/smb', '3389/rdp'], role: '古いバックアップ置き場(?)' },
};

export const INTERNET_FACING: HostId[] = ['web', 'mail', 'vpn'];
/** 乗っ取った機器から、次に届く機器 */
export const LINKS: Record<HostId, HostId[]> = {
  web: ['file'], mail: ['pc'], vpn: ['pc'], pc: ['file', 'admin', 'decoy'], file: ['admin', 'db', 'decoy'], admin: ['db'], db: [], decoy: [],
};
/** その機器に保存されている、他の機器の管理者パスワード */
export const CREDENTIALS: Record<HostId, HostId[]> = {
  web: ['file'], mail: ['pc'], vpn: ['pc'], pc: ['file', 'admin'], file: ['db'], admin: ['db', 'file'], db: [], decoy: [],
};

export const CONTROL_IDS = ['firewall', 'ids', 'edr', 'waf', 'mailfilter', 'mfa', 'dlp', 'backup', 'honeypot'] as const;
export type ControlId = (typeof CONTROL_IDS)[number];

export const CONTROLS: Record<ControlId, { name: string; role: string; levels: [string, string, string] }> = {
  firewall: { name: 'ファイアウォール', role: '通ってはいけない通信を止める', levels: ['外からのSSHを遮断', '社員PC→管理者PCの通信を遮断', 'ファイルサーバー→DBの通信を遮断'] },
  ids: { name: '侵入検知(IDS)', role: '通信の異常を見つけて追跡を早める', levels: ['追跡の速さ +25%', '追跡の速さ +50%', '追跡の速さ +75%'] },
  edr: { name: '端末監視(EDR)', role: '権限昇格を防ぎ、端末内の操作を見張る', levels: ['権限昇格Lv1を防ぐ', '権限昇格Lv2を防ぐ', '権限昇格Lv3を防ぐ'] },
  waf: { name: 'Webアプリ防御(WAF)', role: 'SQLインジェクションを止める', levels: ['SQLi Lv1を防ぐ', 'SQLi Lv2を防ぐ', 'SQLi Lv3を防ぐ'] },
  mailfilter: { name: 'メール対策・訓練', role: '偽メールを見抜く', levels: ['フィッシングLv1を防ぐ', 'フィッシングLv2を防ぐ', 'フィッシングLv3を防ぐ'] },
  mfa: { name: '多要素認証', role: 'パスワードを知られても入れなくする', levels: ['VPNに適用', '管理者PCにも適用', 'ファイルサーバーとDBにも適用'] },
  dlp: { name: '情報持ち出し監視(DLP)', role: '大量の送信を見つける', levels: ['持ち出しが目立つ', 'さらに目立つ', '非常に目立つ'] },
  backup: { name: 'バックアップ', role: '暗号化されても復旧できる', levels: ['被害を1/3軽減', '被害を2/3軽減', '暗号化の被害なし'] },
  honeypot: { name: 'おとりサーバー', role: '偽の宝物に触れた攻撃者をあぶり出す', levels: ['触れると追跡 +20', '触れると追跡 +35', '触れると追跡 +50'] },
};

export const TOOL_IDS = ['exploit', 'crack', 'phish', 'sqli', 'privesc', 'stealth'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export const TOOLS: Record<ToolId, { name: string; role: string }> = {
  exploit: { name: '脆弱性攻撃キット', role: 'Lvより低いパッチの機器に侵入できる。Lv3でゼロデイが2回' },
  crack: { name: 'パスワード解析', role: 'Lvより低い強度のパスワードを破れる' },
  phish: { name: '偽メール作成', role: 'Lvより低いメール対策をすり抜ける' },
  sqli: { name: 'SQLインジェクション', role: 'Lvより低いWAFを越えて、Webからデータを抜く' },
  privesc: { name: '権限昇格ツール', role: 'Lvより低いEDRをかいくぐって管理者になる' },
  stealth: { name: '匿名化・隠ぺい', role: '追跡されにくくなる(Lvごとに -15%)' },
};
