// 工房の自作問題。作り手が書いた内容から、そのまま端末を組み立てる。
import { createRng } from '../../logic/rules';
import { generate } from '../daily/generate';
import type { Behavior } from '../live/behaviors';
import { DOCS, file, memo, script } from '../stages/common';
import type { Stage, VFile, VProc, VStartup } from '../types';

export type Autorun = 'none' | 'run' | 'task' | 'download';
export interface Item {
  name: string;
  folder: string;
  signer: string;
  hidden: boolean;
  running: boolean;
  cloaked: boolean;
  behavior: Behavior | 'none';
  autorun: Autorun;
  autorunName: string;
  /** 起こし合う相手の番号。いなければ -1 */
  partner: number;
  /** この自動起動が作り直す相手の番号。なければ -1 */
  restores: number;
  lock: string;
}
export interface App { name: string; folder: string; signer: string; running: boolean }
export interface Note { name: string; text: string }
export interface Custom {
  v: 2;
  title: string;
  greeting: string;
  items: Item[];
  apps: App[];
  notes: Note[];
  hints: string;
  log: string;
  /** 正規ファイル一覧を置くか */
  list: boolean;
  seed: number;
}

export const LIMITS = { items: 8, apps: 6, notes: 4, name: 40, folder: 80, text: 400, title: 24, words: 60 };
export const FOLDER_CHOICES = [
  'C:\\Users\\night\\AppData\\Roaming', 'C:\\Users\\night\\AppData\\Temp', 'C:\\Users\\night\\Downloads', 'C:\\ProgramData\\Update',
  'C:\\Windows\\System32\\drivers', 'C:\\Windows\\System32', 'C:\\Program Files\\NightTools',
];

export const newItem = (n: number): Item => ({
  name: `virus${n}.exe`, folder: FOLDER_CHOICES[0], signer: '署名なし', hidden: false, running: true, cloaked: false,
  behavior: 'none', autorun: 'run', autorunName: `Helper ${n}`, partner: -1, restores: -1, lock: '',
});
export const newApp = (n: number): App => ({ name: `tool${n}.exe`, folder: FOLDER_CHOICES[6], signer: 'NightTools', running: true });
export const newCustom = (seed: number): Custom => ({
  v: 2, title: '', greeting: '', items: [newItem(1)], apps: [newApp(1)], notes: [], hints: '', log: '', list: true, seed,
});

const path = (x: { folder: string; name: string }) => `${x.folder}\\${x.name}`.toLowerCase();

/** 公開できない理由。問題なければ空文字 */
export function customError(c: Custom): string {
  if (!c.items.length) return 'ウイルスを1つ以上作ってください。';
  const all = [...c.items, ...c.apps];
  if (all.some((x) => !x.name.trim() || !x.folder.trim())) return '名前か置き場所が空のファイルがあります。';
  if (new Set(all.map(path)).size !== all.length) return '同じ場所に同じ名前のファイルが2つあります。';
  for (const [i, x] of c.items.entries()) {
    const label = `ウイルス${i + 1}（${x.name}）`;
    if (x.lock && !/^\d{4}$/.test(x.lock)) return `${label}の暗証番号は4桁の数字にしてください。`;
    if (x.lock && !c.notes.some((n) => n.text.includes(x.lock))) return `${label}の暗証番号 ${x.lock} が、どのメモにも書かれていません。手がかりをメモに入れてください。`;
    if (x.partner >= 0 && (x.partner === i || !c.items[x.partner] || !x.running || !c.items[x.partner].running)) return `${label}の相棒は、動いている別のウイルスを選んでください。`;
    if (x.restores >= 0 && (x.restores === i || !c.items[x.restores] || x.autorun !== 'task')) return `${label}の「作り直す相手」は、自動起動が「タスク」のときに別のウイルスを選んでください。`;
    if (x.cloaked && !x.running) return `${label}は動いていないので、隠れプロセスにできません。`;
    if (x.behavior !== 'none' && !x.running) return `${label}は動いていないので、行動できません。`;
  }
  return '';
}

export function buildCustom(c: Custom): Stage {
  const base = generate(c.seed, c.title || '名もなき感染', { parts: [], decoys: 0 }).stage;
  const random = createRng(c.seed + 7);
  const used = new Set<string>();
  const hash = () => {
    let h: string;
    do h = Math.floor(random() * 0xffff).toString(16).toUpperCase().padStart(4, '0'); while (used.has(h));
    used.add(h);
    return h;
  };
  const hashes = c.items.map(hash);
  const files: VFile[] = c.items.map((x, i) => file(`m${i}`, x.folder, x.name, 'malware', x.signer, `12/27 0${1 + (i % 2)}:${String((i * 17) % 60).padStart(2, '0')}`, `${48 + i * 11} KB`, {
    hash: hashes[i], hidden: x.hidden, lock: x.lock || undefined,
    content: x.restores >= 0 && c.items[x.restores] ? script(`copy ${x.folder}\\${x.name} ${c.items[x.restores].folder}\\${c.items[x.restores].name}`) : undefined,
  }));
  const apps: VFile[] = c.apps.map((a, i) => file(`a${i}`, a.folder, a.name, 'app', a.signer, '03/12 09:00', `${120 + i * 30} KB`, { hash: hash() }));
  const procs: VProc[] = [];
  const startups: VStartup[] = [];
  const connections: { pid: number; dest: string }[] = [];
  c.items.forEach((x, i) => {
    const pid = 3000 + i * 641 + Math.floor(random() * 600);
    if (x.running) {
      procs.push({ id: `p-m${i}`, fileId: `m${i}`, pid, cloaked: x.cloaked || undefined, behavior: x.behavior === 'none' ? undefined : x.behavior });
      if (x.cloaked || x.behavior === 'spy' || x.autorun === 'download') connections.push({ pid, dest: '203.0.113.9:443' });
    }
    if (x.autorun !== 'none') {
      const source = x.autorun === 'run' ? 'スタートアップ' : x.autorun === 'task' ? 'タスクスケジューラ' : 'ダウンロードジョブ';
      startups.push({
        id: `s-m${i}`, name: x.autorunName || x.name, source, fileId: `m${i}`,
        fetches: x.autorun === 'download' ? [`m${i}`] : undefined,
        restores: x.restores >= 0 ? [`m${x.restores}`] : undefined,
      });
    }
  });
  c.items.forEach((x, i) => {
    if (x.partner < 0) return;
    const a = procs.find((p) => p.id === `p-m${i}`);
    const b = procs.find((p) => p.id === `p-m${x.partner}`);
    if (!a || !b) return;
    a.guards = Array.from(new Set([...(a.guards ?? []), b.id]));
    b.guards = Array.from(new Set([...(b.guards ?? []), a.id]));
  });
  c.apps.forEach((a, i) => {
    if (a.running) procs.push({ id: `p-a${i}`, fileId: `a${i}`, pid: 8000 + i * 173 });
  });

  const residents = base.files.filter((f) => f.kind === 'system');
  const documents = base.files.filter((f) => f.id.startsWith('doc'));
  const listText = `名前 / 置き場所 / ハッシュ\n${[...residents, ...apps].map((f) => `${f.name}  ${f.folder}  ${f.hash}`).join('\n')}\n\nここにないプログラムは偽物。`;
  const notes = c.notes.map((n, i) => file(`note${i}`, DOCS, n.name || `メモ${i + 1}.txt`, 'data', '—', '12/26 22:10', '1 KB', { content: n.text }));
  const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

  return {
    title: c.title || '名もなき感染',
    brief: '誰かが手作りした感染です。調べて、すべて追い出してください。',
    greeting: c.greeting || '私の作った罠へようこそ。',
    taunt: '読み通りです。',
    files: [...shuffle([...files, ...apps, ...residents], random), ...(c.list ? [memo('list', '正規ファイル一覧.txt', listText)] : []), ...notes, ...documents],
    procs: shuffle([...base.procs, ...procs], random),
    startups: shuffle(startups, random),
    connections: connections.length ? connections : undefined,
    log: lines(c.log),
    hints: lines(c.hints),
    clear: '駆除完了。',
    explain: c.items.map((x) => `${x.folder}\\${x.name} がウイルスでした。`),
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function isCustom(value: unknown): value is Custom {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const list = (v: unknown, max: number, ok: (x: Record<string, unknown>) => boolean) =>
    Array.isArray(v) && v.length <= max && v.every((x) => typeof x === 'object' && x !== null && ok(x as Record<string, unknown>));
  const file = (x: Record<string, unknown>) => str(x.name, LIMITS.name) && str(x.folder, LIMITS.folder) && str(x.signer, LIMITS.name) && typeof x.running === 'boolean';
  return c.v === 2 && str(c.title, LIMITS.title) && str(c.greeting, LIMITS.words) && str(c.hints, LIMITS.text) && str(c.log, LIMITS.text)
    && typeof c.list === 'boolean' && Number.isInteger(c.seed)
    && list(c.items, LIMITS.items, (x) => file(x) && typeof x.hidden === 'boolean' && typeof x.cloaked === 'boolean'
      && ['none', 'ransom', 'worm', 'miner', 'spy', 'popup'].includes(x.behavior as string) && ['none', 'run', 'task', 'download'].includes(x.autorun as string)
      && str(x.autorunName, LIMITS.name) && Number.isInteger(x.partner) && Number.isInteger(x.restores) && str(x.lock, 4))
    && list(c.apps, LIMITS.apps, file)
    && list(c.notes, LIMITS.notes, (x) => str(x.name, LIMITS.name) && str(x.text, LIMITS.text));
}

export function encodeCustom(c: Custom): string {
  const bytes = new TextEncoder().encode(JSON.stringify(c));
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCustom(code: string): Custom | null {
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const value: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0))));
    return isCustom(value) && !customError(value) ? value : null;
  } catch {
    return null;
  }
}
