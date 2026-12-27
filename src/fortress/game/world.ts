// 会社の型。型ごとに機器の中身と通り道が違うので、攻め方も守り方も変わる。
import { CREDENTIALS, HOSTS, LINKS, type Host, type HostId } from './content';

export interface World { kind: string; company: string; hosts: Record<HostId, Host>; links: Record<HostId, HostId[]>; creds: Record<HostId, HostId[]> }

const skin = (changes: Partial<Record<HostId, Partial<Host>>>): Record<HostId, Host> =>
  Object.fromEntries(Object.entries(HOSTS).map(([id, h]) => [id, { ...h, ...changes[id as HostId] }])) as Record<HostId, Host>;

export const WORLDS: Omit<World, 'company'>[] = [
  { kind: '商社', hosts: HOSTS, links: LINKS, creds: CREDENTIALS },
  {
    kind: '病院',
    hosts: skin({
      web: { name: '予約サイト' }, pc: { name: '受付PC', domain: 'ws-front.corp.local' }, file: { name: '検査画像サーバー', role: '検査の画像と紹介状を保管' },
      vpn: { name: '保守用VPN', role: '医療機器の業者が使う回線。管理者PCに直接つながる' }, db: { name: '電子カルテ', role: '患者の診療記録。一番守るべき情報' },
    }),
    links: { web: ['file'], mail: ['pc'], vpn: ['admin'], pc: ['file', 'admin', 'decoy'], file: ['db', 'decoy'], admin: ['db'], db: [], decoy: [] },
    creds: { web: ['file'], mail: ['pc'], vpn: ['admin'], pc: ['file', 'admin'], file: ['db'], admin: ['db'], db: [], decoy: [] },
  },
  {
    kind: '工場',
    hosts: skin({
      web: { name: '取引先ポータル', role: '取引先が図面を受け取るサイト。社内の現場PCとつながる' }, pc: { name: '現場PC', domain: 'ws-line.corp.local' },
      file: { name: '生産管理サーバー', role: '生産計画と発注の記録。VPNから直接届く' }, db: { name: '設計図データベース', role: '製品の設計図。一番守るべき情報' },
    }),
    links: { web: ['pc'], mail: ['pc'], vpn: ['file'], pc: ['file', 'admin', 'decoy'], file: ['admin', 'db', 'decoy'], admin: ['db', 'file'], db: [], decoy: [] },
    creds: { web: ['pc'], mail: ['pc'], vpn: ['file'], pc: ['file', 'admin'], file: ['admin'], admin: ['db', 'file'], db: [], decoy: [] },
  },
];

const COMPANIES = ['あおぞら', 'みなと', 'ひかり', 'こだま', 'さくら野', 'つばさ', 'かえで', 'しおかぜ', 'ほくと', 'わかば'];
const SUFFIX = ['商事', '総合病院', '製作所'];

export function worldOf(seed: number): World {
  const i = seed % WORLDS.length;
  return { ...WORLDS[i], company: `${COMPANIES[Math.floor(seed / 7) % COMPANIES.length]}${SUFFIX[i]}` };
}

/** その日の状況。同じ会社でも立ち回りが変わる */
export const CONDITIONS = [
  { name: '平常どおり', text: '特別な事情はありません。', noise: 1, zerodays: 0 },
  { name: '深夜帯', text: '監視の当番が手薄です。追跡が15%遅くなります。', noise: 0.85, zerodays: 0 },
  { name: '監査期間中', text: '監視が強化されています。追跡が20%速くなります。', noise: 1.2, zerodays: 0 },
  { name: 'システム移行中', text: '設定の穴が多い時期です。ゼロデイを1回多く使えます。', noise: 1, zerodays: 1 },
] as const;
export const conditionOf = (seed: number) => CONDITIONS[Math.floor(seed / 3) % CONDITIONS.length];

/** ランクが上がるほど、選択肢が増え、監視も鋭くなる(守りの予算と道具は同じ) */
export const GRADES = [
  { options: 4, noise: 1 }, { options: 4, noise: 1.05 }, { options: 5, noise: 1.05 }, { options: 5, noise: 1.1 }, { options: 6, noise: 1.15 }, { options: 6, noise: 1.2 },
] as const;
