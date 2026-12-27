// 本日の感染を組み立てる部品。1つの部品が1つの仕掛けと、その解き方を持つ。
import { APPDATA, MS, NONE, SYS, TEMP, file, script } from '../stages/common';
import type { VFile, VProc, VStartup } from '../types';

export type Step = [op: 'suspend' | 'kill' | 'delete' | 'repair' | 'off' | 'offline', id?: string];

export interface Part {
  files: VFile[];
  procs: VProc[];
  startups: VStartup[];
  /** 通信モニタに出す PID */
  dials?: number[];
  log: string[];
  solution: Step[];
  hint: string;
  explain: string;
}

/** 乱数と、問題全体で重複させない名前・番号の払い出し */
export interface Kit {
  pick<T>(items: readonly T[]): T;
  name(): string;
  pid(): number;
  hash(): string;
  time(): string;
}

const VIDEO = 'C:\\Program Files\\VideoCo';
const PART_NAMES = ['codec.dll', 'filter.dll', 'render.dll'] as const;

/** 偽物のファイル。署名は偽造されていることもあるので、決め手はハッシュ */
function fake(kit: Kit, id: string, at: string, folder?: string, name = kit.name()): VFile {
  return file(id, folder ?? kit.pick([APPDATA, TEMP, `${SYS}\\drivers`, SYS]), name, 'malware',
    kit.pick([NONE, NONE, MS, 'NVIDIA Corporation']), `12/27 ${at}`, `${kit.pick([21, 48, 64, 96, 132])} KB`, { hash: kit.hash() });
}

function lone(kit: Kit): Part {
  const at = kit.time();
  const f = fake(kit, 'lone', at);
  const pid = kit.pid();
  return {
    files: [f],
    procs: [{ id: 'p-lone', fileId: 'lone', pid }],
    startups: [{ id: 's-lone', name: 'Helper Service', source: 'スタートアップ', fileId: 'lone' }],
    log: [`${at} ${f.name} が作成されました`],
    solution: [['kill', 'p-lone'], ['delete', 'lone']],
    hint: `単独犯がいます。一覧にないハッシュのプロセスを探してください。`,
    explain: `${f.name} は単独犯。終了して削除するだけでした。`,
  };
}

function restore(kit: Kit): Part {
  const at = kit.time();
  const main = fake(kit, 'r-main', at, APPDATA);
  const spare = kit.pick(['sys.bak', 'cache.dat', 'thumb.tmp']);
  const task = kit.pick(['DailyCleanup', 'Disk Care', 'Night Backup']);
  const bat = file('r-bat', TEMP, kit.pick(['cleanup.bat', 'care.bat', 'tidy.bat']), 'malware', NONE, `12/27 ${at}`, '1 KB', {
    hash: kit.hash(), content: script(`copy %APPDATA%\\.cache\\${spare} %APPDATA%\\${main.name}`),
  });
  const bak = file('r-bak', `${APPDATA}\\.cache`, spare, 'malware', NONE, `12/27 ${at}`, main.size, { hidden: true, hash: main.hash });
  const pid = kit.pid();
  return {
    files: [main, bat, bak],
    procs: [{ id: 'p-r', fileId: 'r-main', pid }],
    startups: [{ id: 's-r', name: task, source: 'タスクスケジューラ', fileId: 'r-bat', restores: ['r-main'] }],
    log: [`${at} タスク「${task}」が登録されました`],
    solution: [['kill', 'p-r'], ['delete', 'r-main'], ['delete', 'r-bat'], ['delete', 'r-bak']],
    hint: `タスク「${task}」が何をしているか、中身を読んでください。隠しファイルも関係します。`,
    explain: `タスク「${task}」が、隠しファイル ${spare} から ${main.name} を作り直していました。`,
  };
}

function pair(kit: Kit): Part {
  const at = kit.time();
  const a = fake(kit, 'd-a', at);
  const b = fake(kit, 'd-b', at);
  const [pa, pb] = [kit.pid(), kit.pid()];
  return {
    files: [a, b],
    procs: [{ id: 'p-da', fileId: 'd-a', pid: pa, guards: ['p-db'] }, { id: 'p-db', fileId: 'd-b', pid: pb, guards: ['p-da'] }],
    startups: [{ id: 's-d', name: 'Sync Host', source: 'スタートアップ', fileId: 'd-a' }],
    log: [`${at} PID ${pa} と PID ${pb} が同時に開始しました`],
    solution: [['suspend', 'p-da'], ['kill', 'p-db'], ['kill', 'p-da'], ['delete', 'd-a'], ['delete', 'd-b']],
    hint: `終了しても戻る2匹がいます。片方を眠らせてください。`,
    explain: `${a.name} と ${b.name} は、互いを起こし合う二人組でした。`,
  };
}

function family(kit: Kit): Part {
  const at = kit.time();
  const mom = fake(kit, 'f-mom', at, `${SYS}\\drivers`);
  const kids = [fake(kit, 'f-c1', at), fake(kit, 'f-c2', at)];
  const pid = kit.pid();
  const kidPids = [kit.pid(), kit.pid()];
  return {
    files: [mom, ...kids],
    procs: [
      { id: 'p-mom', fileId: 'f-mom', pid, guards: ['p-c1', 'p-c2'], deadman: ['p-c1', 'p-c2'] },
      { id: 'p-c1', fileId: 'f-c1', pid: kidPids[0] },
      { id: 'p-c2', fileId: 'f-c2', pid: kidPids[1] },
    ],
    startups: [{ id: 's-mom', name: 'Core Service', source: 'スタートアップ', fileId: 'f-mom' }],
    log: kidPids.map((child) => `${at} PID ${pid} が PID ${child} を生成`),
    solution: [['suspend', 'p-mom'], ['kill', 'p-c1'], ['kill', 'p-c2'], ['kill', 'p-mom'],
      ['delete', 'f-mom'], ['delete', 'f-c1'], ['delete', 'f-c2']],
    hint: `イベントログで親子を確かめてください。子がいる間に親を終了してはいけません。`,
    explain: `PID ${pid} が親でした。親を眠らせ、子、親の順に終了します。`,
  };
}

function fetch(kit: Kit): Part {
  const at = kit.time();
  const f = fake(kit, 'n-main', at, TEMP);
  const job = kit.pick(['Update Job', 'Telemetry', 'Asset Sync']);
  const pid = kit.pid();
  return {
    files: [f],
    procs: [{ id: 'p-n', fileId: 'n-main', pid }],
    startups: [{ id: 's-n', name: job, source: 'ダウンロードジョブ', fileId: 'n-main', fetches: ['n-main'] }],
    dials: [pid],
    log: [`${at} 「${job}」が 203.0.113.9 から ${f.name} を取得しました`],
    solution: [['offline'], ['off', 's-n'], ['kill', 'p-n'], ['delete', 'n-main']],
    hint: `消しても届くファイルがあります。通信を切ってから「${job}」を外してください。`,
    explain: `「${job}」が外から ${f.name} を取り寄せていました。通信を切るのが先でした。`,
  };
}

function infected(kit: Kit): Part {
  const at = kit.time();
  const partName = kit.pick(PART_NAMES);
  const part = file('i-part', VIDEO, partName, 'infected', 'VideoCo', '02/01 10:00', '310 KB', { hash: kit.hash() });
  const inj = fake(kit, 'i-inj', at);
  const pid = kit.pid();
  return {
    files: [part, inj],
    procs: [{ id: 'p-i', fileId: 'i-inj', pid, infects: ['i-part'] }],
    startups: [{ id: 's-i', name: 'Media Helper', source: 'スタートアップ', fileId: 'i-inj', infects: ['i-part'] }],
    log: [`${at} ${partName} の内容が変更されました`],
    solution: [['kill', 'p-i'], ['delete', 'i-inj'], ['repair', 'i-part']],
    hint: `${partName} は本物が書き換えられています。書き換えている者を止めてから修復してください。`,
    explain: `${partName} は削除ではなく修復。先に書き換え役の ${inj.name} を消す必要がありました。`,
  };
}

function cloaked(kit: Kit): Part {
  const at = kit.time();
  const seen = fake(kit, 'h-seen', at);
  const ghost = fake(kit, 'h-ghost', at, `${SYS}\\drivers`);
  const [ps, pg] = [kit.pid(), kit.pid()];
  return {
    files: [seen, ghost],
    procs: [
      { id: 'p-seen', fileId: 'h-seen', pid: ps, guards: ['p-ghost'] },
      { id: 'p-ghost', fileId: 'h-ghost', pid: pg, guards: ['p-seen'], cloaked: true },
    ],
    startups: [{ id: 's-h', name: 'Spooler Ex', source: 'スタートアップ', fileId: 'h-ghost' }],
    dials: [ps, pg],
    log: [`${at} drivers フォルダーに変更がありました`],
    solution: [['suspend', 'p-ghost'], ['kill', 'p-seen'], ['kill', 'p-ghost'], ['delete', 'h-seen'], ['delete', 'h-ghost']],
    hint: `通信モニタに、タスクマネージャーにない PID があります。先に眠らせてください。`,
    explain: `PID ${pg} は一覧に出ないプロセスで、${seen.name} と起こし合っていました。`,
  };
}

export const PARTS = [lone, restore, pair, family, fetch, infected, cloaked] as const;
