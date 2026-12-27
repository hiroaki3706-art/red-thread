// 仕掛ける側の設計図と、そこから端末を組み立てる処理。どう組んでも必ず解けるようにする。
import { createRng } from '../../logic/rules';
import { generate } from '../daily/generate';
import type { Step } from '../daily/modules';
import type { Behavior } from '../live/behaviors';
import { APPDATA, MS, NONE, SYS, TEMP, file, script } from '../stages/common';
import type { Stage, VFile, VProc, VStartup } from '../types';

interface Option { label: string; cost: number; note: string }

export const NAMES = {
  'svch0st.exe': { label: 'svch0st.exe', cost: 0, note: 'o が数字の 0' },
  'chrome_update.exe': { label: 'chrome_update.exe', cost: 0, note: '更新プログラムのふり' },
  '請求書.pdf.exe': { label: '請求書.pdf.exe', cost: 0, note: '書類に見せかけた二重拡張子' },
  'OneDriveSync.exe': { label: 'OneDriveSync.exe', cost: 1, note: '実在しそうな名前' },
  'lsass.exe': { label: 'lsass.exe', cost: 2, note: '本物と同じ名前（場所が違う）' },
  'explorer.exe': { label: 'explorer.exe', cost: 2, note: '本物と同じ名前（場所が違う）' },
} satisfies Record<string, Option>;

export const FOLDERS = {
  temp: { label: '一時フォルダー', cost: 0, note: '定番の隠れ場所', path: TEMP },
  appdata: { label: 'AppData', cost: 0, note: 'アプリ設定の置き場', path: APPDATA },
  downloads: { label: 'ダウンロード', cost: 0, note: '開いてしまった添付', path: 'C:\\Users\\night\\Downloads' },
  programdata: { label: 'ProgramData', cost: 1, note: '全ユーザー共通の置き場', path: 'C:\\ProgramData\\Update' },
  drivers: { label: 'drivers', cost: 1, note: 'システムの奥', path: `${SYS}\\drivers` },
} satisfies Record<string, Option & { path: string }>;

export const PERSISTS = {
  none: { label: 'なし', cost: 0, note: '再起動で止まる' },
  run: { label: 'レジストリ Run', cost: 1, note: 'ログオンのたびに起動' },
  task: { label: 'タスクスケジューラ', cost: 2, note: '復元用バックアップも作れる' },
  download: { label: '外部から再取得', cost: 3, note: '通信を切るまで消せない' },
} satisfies Record<string, Option>;

export const ACTIONS = {
  none: { label: '潜伏', cost: 0, note: '何もしない' },
  miner: { label: '採掘', cost: 1, note: 'CPUを使い切る' },
  spy: { label: '盗み見', cost: 1, note: 'データを外へ送る' },
  popup: { label: '偽警告', cost: 1, note: '偽のボタンを押させる' },
  worm: { label: '自己増殖', cost: 2, note: '写しを増やす' },
  ransom: { label: '身代金', cost: 3, note: '書類を暗号化。全部で負け' },
} satisfies Record<string, Option>;

export const EXTRAS = {
  hidden: { label: '隠しファイル', cost: 1, note: '設定を変えないと見えない' },
  forged: { label: '署名の偽造', cost: 1, note: 'Microsoft に見せる' },
  cloaked: { label: 'ルートキット', cost: 2, note: 'タスクマネージャーに出ない' },
  backup: { label: '自己修復', cost: 2, note: '再起動で作り直す（タスク型のみ）' },
  guard: { label: '相互監視', cost: 2, note: '1つ前の仕掛けと起こし合う' },
} satisfies Record<string, Option>;

export type NameId = keyof typeof NAMES;
export type FolderId = keyof typeof FOLDERS;
export type PersistId = keyof typeof PERSISTS;
export type ActionId = keyof typeof ACTIONS;
export type ExtraId = keyof typeof EXTRAS;

export interface Unit {
  name: NameId;
  folder: FolderId;
  persist: PersistId;
  action: ActionId;
  extras: ExtraId[];
}

export interface Plan { seed: number; units: Unit[] }

export const UNIT_COST = 2;
export const MAX_UNITS = 4;

export const unitCost = (u: Unit): number =>
  UNIT_COST + NAMES[u.name].cost + FOLDERS[u.folder].cost + PERSISTS[u.persist].cost + ACTIONS[u.action].cost
  + u.extras.reduce((sum, e) => sum + EXTRAS[e].cost, 0);
export const planCost = (plan: Plan): number => plan.units.reduce((sum, u) => sum + unitCost(u), 0);

const has = (table: object, key: unknown) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);

/** 設計の誤り。問題なければ空文字 */
export function planError(plan: Plan, budget: number): string {
  if (!plan.units.length) return '仕掛けを1つ以上追加してください。';
  if (plan.units.length > MAX_UNITS) return `仕掛けは${MAX_UNITS}つまでです。`;
  const places = plan.units.map((u) => `${u.folder}/${u.name}`);
  if (new Set(places).size !== places.length) return '同じ場所に同じ名前は置けません。名前か場所を変えてください。';
  if (plan.units.some((u) => u.extras.includes('backup') && u.persist !== 'task')) return '「自己修復」は、居座り方が「タスクスケジューラ」のときだけ使えます。';
  if (plan.units[0].extras.includes('guard')) return '「相互監視」は2つ目以降の仕掛けに付けてください。';
  const over = planCost(plan) - budget;
  return over > 0 ? `予算が${over}足りません。仕掛けか追加機能を減らしてください。` : '';
}

/** 通信で届いた設計図は、形を確かめてから使う */
export function isPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return Number.isInteger(p.seed) && Array.isArray(p.units) && p.units.length >= 1 && p.units.length <= MAX_UNITS
    && p.units.every((u: Record<string, unknown>) => u !== null && typeof u === 'object' && has(NAMES, u.name) && has(FOLDERS, u.folder)
      && has(PERSISTS, u.persist) && has(ACTIONS, u.action) && Array.isArray(u.extras) && u.extras.every((e) => has(EXTRAS, e))
      && new Set(u.extras).size === u.extras.length);
}

/** 予算内で適当に組む（CPUが仕掛ける側のとき） */
export function randomPlan(seed: number, budget: number): Plan {
  const random = createRng(seed);
  const pick = <T extends string>(table: Record<T, Option>) => {
    const keys = Object.keys(table) as T[];
    return keys[Math.floor(random() * keys.length)];
  };
  const plan: Plan = { seed, units: [] };
  for (let tries = 0; tries < 200 && plan.units.length < MAX_UNITS; tries++) {
    const extras = (Object.keys(EXTRAS) as ExtraId[]).filter(() => random() < 0.2);
    const unit: Unit = { name: pick(NAMES), folder: pick(FOLDERS), persist: pick(PERSISTS), action: pick(ACTIONS), extras };
    if (!planError({ seed, units: [...plan.units, unit] }, budget)) plan.units.push(unit);
  }
  return plan;
}

export interface Trap { stage: Stage; solution: Step[] }

export function buildTrap(plan: Plan, title: string): Trap {
  const base = generate(plan.seed, title, { parts: [], decoys: 3 }).stage;
  const random = createRng(plan.seed + 1);
  const used = new Set<number>(base.procs.map((p) => p.pid));
  const number = (min: number, span: number) => {
    let n = min + Math.floor(random() * span);
    while (used.has(n)) n++;
    used.add(n);
    return n;
  };
  const hex = () => number(4096, 60000).toString(16).toUpperCase().slice(-4);

  const files: VFile[] = [];
  const procs: VProc[] = [];
  const startups: VStartup[] = [];
  const connections: { pid: number; dest: string }[] = [];
  const log: string[] = [];
  const explain: string[] = [];

  plan.units.forEach((u, i) => {
    const id = `u${i}`;
    const path = FOLDERS[u.folder].path;
    const time = `0${1 + Math.floor(random() * 2)}:${String(Math.floor(random() * 60)).padStart(2, '0')}`;
    const hash = hex();
    const signer = u.extras.includes('forged') ? MS : NONE;
    const size = `${40 + Math.floor(random() * 90)} KB`;
    files.push(file(id, path, u.name, 'malware', signer, `12/27 ${time}`, size, { hash, hidden: u.extras.includes('hidden') }));
    const pid = number(3000, 6000);
    const proc: VProc = { id: `p-${id}`, fileId: id, pid };
    if (u.extras.includes('cloaked')) proc.cloaked = true;
    if (u.action !== 'none') proc.behavior = u.action as Behavior;
    if (i > 0 && u.extras.includes('guard')) {
      const prev = procs[i - 1];
      prev.guards = [...(prev.guards ?? []), proc.id];
      proc.guards = [prev.id];
    }
    procs.push(proc);
    if (u.extras.includes('cloaked') || u.action === 'spy' || u.persist === 'download') connections.push({ pid, dest: '203.0.113.9:443' });
    log.push(`${time} ${u.folder === 'downloads' ? 'メールの添付ファイルが実行されました' : `${path}\\${u.name} が作成されました`}`);
    const entry = `${u.name.replace(/\.(pdf\.)?exe$/, '')} Service ${i + 1}`;
    if (u.persist === 'run') startups.push({ id: `s-${id}`, name: entry, source: 'スタートアップ', fileId: id });
    if (u.persist === 'download') startups.push({ id: `s-${id}`, name: entry, source: 'ダウンロードジョブ', fileId: id, fetches: [id] });
    if (u.persist === 'task' && !u.extras.includes('backup')) startups.push({ id: `s-${id}`, name: entry, source: 'タスクスケジューラ', fileId: id });
    if (u.extras.includes('backup')) {
      const spare = `cache${i}.dat`;
      files.push(file(`${id}-bat`, TEMP, `repair${i}.bat`, 'malware', NONE, `12/27 ${time}`, '1 KB', {
        hash: hex(), content: script(`copy ${APPDATA}\\.cache\\${spare} ${path}\\${u.name}\nstart ${path}\\${u.name}`),
      }));
      files.push(file(`${id}-bak`, `${APPDATA}\\.cache`, spare, 'malware', NONE, `12/27 ${time}`, size, { hidden: true, hash }));
      startups.push({ id: `s-${id}`, name: entry, source: 'タスクスケジューラ', fileId: `${id}-bat`, restores: [id] });
      // 復元されたファイルは、同じ仕掛けの中で起動もする
      startups.push({ id: `s-${id}-go`, name: `${entry} Loader`, source: 'タスクスケジューラ', fileId: id });
    }
    explain.push(`${u.name}：${PERSISTS[u.persist].label}／${ACTIONS[u.action].label}${u.extras.length ? `／${u.extras.map((e) => EXTRAS[e].label).join('・')}` : ''}`);
  });

  const stage: Stage = {
    ...base,
    brief: '誰かがこの端末にウイルスを仕掛けました。時間内にすべて追い出して、再起動で確認してください。',
    greeting: '見つけられますか。時間は待ってくれませんよ。',
    taunt: 'そこは読んでいました。',
    files: [...files, ...base.files],
    procs: [...base.procs, ...procs],
    startups: [...base.startups, ...startups],
    connections: connections.length ? connections : undefined,
    log: log.sort(),
    hints: [],
    clear: '駆除完了。この端末は取り戻されました。',
    explain,
  };
  const solution: Step[] = [
    ...(plan.units.some((u) => u.persist === 'download') ? [['offline'] as Step] : []),
    ...startups.filter((s) => s.fetches).map((s): Step => ['off', s.id]),
    ...procs.map((p): Step => ['suspend', p.id]),
    ...procs.map((p): Step => ['kill', p.id]),
    ...files.map((f): Step => ['delete', f.id]),
  ];
  return { stage, solution };
}
