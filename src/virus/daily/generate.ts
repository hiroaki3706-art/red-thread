// 種（日付など）から、必ず解ける問題を1つ組み立てる。
import { createRng, shuffled } from '../../logic/rules';
import { APPDATA, MS, SYS, explorer, file, memo } from '../stages/common';
import type { Behavior } from '../live/behaviors';
import type { PartId } from '../maker/code';
import { PART_IDS } from '../maker/code';
import type { Stage, VFile, VProc, VStartup } from '../types';
import { PARTS, type Kit, type Part, type Step } from './modules';

export interface Puzzle {
  stage: Stage;
  /** 解き方の一例。テストで解けることを確かめる */
  solution: Step[];
  /** 解き方の手数。これより少なければ上出来 */
  par: number;
}

const PARTS_PER_PUZZLE = 3;
const DECOYS_PER_PUZZLE = 3;

const MALWARE_NAMES = [
  'svch0st.exe', 'winlogin32.exe', 'exp1orer.exe', 'helper.exe', 'syncd.exe', 'taskhost.exe', 'conhosts.exe',
  'spool32.exe', 'viewer.exe', 'wuauclt32.exe', 'lsass_.exe', 'fontdrv.exe', 'nvhost.exe', 'ctfmom.exe',
  'searchidx.exe', 'dllh0st.exe', 'audiodg2.exe', 'smss32.exe',
];

/** 物騒な名前でも正規。一覧と照合すれば分かる */
const DECOYS: { name: string; folder: string; signer: string; kind: 'app' | 'system' }[] = [
  { name: 'kbd_hook.exe', folder: 'C:\\Program Files\\KeyWorks', signer: 'KeyWorks Inc.', kind: 'app' },
  { name: 'audio_agent.exe', folder: 'C:\\Program Files\\AudioCo', signer: 'AudioCo Ltd.', kind: 'app' },
  { name: 'remote_admin.exe', folder: 'C:\\Program Files\\NightTools', signer: 'NightTools', kind: 'app' },
  { name: 'screen_capture.exe', folder: 'C:\\Program Files\\NightTools', signer: 'NightTools', kind: 'app' },
  { name: 'wuauclt.exe', folder: SYS, signer: MS, kind: 'system' },
  { name: 'agent.exe', folder: APPDATA, signer: 'KeyWorks Inc.', kind: 'app' },
];

const GREETINGS = [
  '今日の私は、昨日の私とは違います。',
  '毎日来てくれるんですね。では、毎日用意します。',
  '手口を混ぜてみました。お口に合うといいのですが。',
  'おはようございます。もう中にいますよ。',
];
const TAUNTS = ['昨日の手は使えませんよ。', 'そこは見ましたか。', 'おかえりなさい。', '順番、合っていますか。'];

const DOCUMENTS = ['家族写真.jpg', '卒業アルバム.zip', '請求書.xlsx', '企画書.docx', '日記.txt', '年賀状.pdf', '録音.mp3', '確定申告.pdf'];
const LIVE_BEHAVIORS: Behavior[] = ['ransom', 'worm', 'popup', 'miner', 'spy'];

/** stage を渡すと、すでにある名前や番号と重ならないようにする */
/** 本物の PC と同じように、何もしていない常駐プロセスが並ぶ */
const RESIDENTS = ['lsass.exe', 'svchost.exe', 'csrss.exe', 'services.exe', 'winlogon.exe', 'dwm.exe', 'RuntimeBroker.exe', 'SearchIndexer.exe', 'fontdrvhost.exe'];

export function createKit(random: () => number, stage?: Stage): Kit {
  const taken = new Set(stage?.files.map((f) => f.name));
  const fresh = shuffled(MALWARE_NAMES, random).filter((name) => !taken.has(name));
  const names = shuffled(MALWARE_NAMES, random).filter((name) => taken.has(name)).concat(fresh);
  const used = new Set<string>(stage?.procs.map((p) => String(p.pid)));
  const unique = (make: () => string): string => {
    let value = make();
    while (used.has(value)) value = make();
    used.add(value);
    return value;
  };
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  return {
    pick: (items) => items[int(0, items.length - 1)],
    name: () => names.pop() as string,
    pid: () => Number(unique(() => String(int(3000, 9899)))),
    hash: () => unique(() => int(0, 0xffff).toString(16).toUpperCase().padStart(4, '0')),
    time: () => `0${int(0, 3)}:${String(int(0, 59)).padStart(2, '0')}`,
  };
}

export interface GenerateOptions {
  parts?: readonly PartId[];
  decoys?: number;
  /** 考えている間もウイルスが動くか */
  live?: boolean;
}

export function generate(seed: number, title: string, options: GenerateOptions = {}): Puzzle {
  const random = createRng(seed);
  const kit = createKit(random);
  const builders = options.parts
    ? options.parts.map((id) => PARTS[PART_IDS.indexOf(id)])
    : shuffled(PARTS, random).slice(0, PARTS_PER_PUZZLE);
  const parts: Part[] = builders.map((build) => build(kit));
  if (options.live !== false) {
    const behaviors = shuffled(LIVE_BEHAVIORS, random);
    parts.forEach((part, i) => {
      if (part.procs[0]) part.procs[0].behavior = behaviors[i % behaviors.length];
    });
  }

  const decoys = shuffled(DECOYS, random).slice(0, options.decoys ?? DECOYS_PER_PUZZLE);
  const decoyFiles = decoys.map((d, i) =>
    // 1つは昨夜の更新にして、日付だけでは決められないようにする
    file(`decoy${i}`, d.folder, d.name, d.kind, d.signer, i === 0 ? '12/27 00:40' : '03/12 09:00', `${kit.pick([64, 140, 410])} KB`,
      { hash: kit.hash() }));
  const decoyProcs: VProc[] = decoyFiles.map((f, i) => ({ id: `p-decoy${i}`, fileId: f.id, pid: kit.pid() }));
  const decoyStartups: VStartup[] = decoyFiles
    .filter((f) => f.kind === 'app')
    .map((f) => ({ id: `s-${f.id}`, name: f.name.replace('.exe', ''), source: 'スタートアップ', fileId: f.id }));

  const windows: VFile = explorer();
  const residents = RESIDENTS.map((name, i) => file(`sys${i}`, SYS, name, 'system', MS, '03/12 09:00', `${90 + i * 37} KB`, { hash: kit.hash() }));
  const residentProcs: VProc[] = residents.map((f, i) => ({ id: `p-${f.id}`, fileId: f.id, pid: 400 + i * 132 }));
  const listed: VFile[] = [windows, ...residents, ...decoyFiles];
  const all = parts.flatMap((p) => p.files);
  // 書き換えられた部品は、一覧には元のハッシュで載る
  const originals = all.filter((f) => f.kind === 'infected').map((f) => ({ ...f, hash: kit.hash() }));
  const rows = shuffled([...listed, ...originals], random).map((f) => `${f.name}  ${f.folder}  ${f.hash}`);
  const list = memo('list', '正規ファイル一覧.txt',
    `名前 / 置き場所 / ハッシュ\n${rows.join('\n')}\n\nこの端末の正しいプログラムはこれで全部。署名の表示は偽造されることがある。\nここと違うものは偽物。名前も場所も合っていてハッシュだけ違うなら、書き換えられた本物だ。`);

  const procs: VProc[] = shuffled([{ id: 'p-explorer', fileId: windows.id, pid: 1204 }, ...residentProcs, ...decoyProcs, ...parts.flatMap((p) => p.procs)], random);
  const dials = parts.flatMap((p) => p.dials ?? []);

  const stage: Stage = {
    title,
    brief: '今日の端末には、仕掛けが3つ混ざっています。正規ファイル一覧と照らし合わせて、すべて追い出してください。',
    greeting: kit.pick(GREETINGS),
    taunt: kit.pick(TAUNTS),
    files: [...shuffled([windows, ...residents, ...decoyFiles, ...all, list], random),
      ...DOCUMENTS.map((name, i) => file(`doc${i}`, 'C:\\Users\\night\\Documents', name, 'data', '—', '11/02 21:10', '2 MB'))],
    procs,
    startups: shuffled([...decoyStartups, ...parts.flatMap((p) => p.startups)], random),
    connections: dials.length === 0 ? undefined : shuffled([
      ...decoyProcs.slice(0, 1).map((p) => ({ pid: p.pid, dest: 'update.example.com' })),
      ...dials.map((pid) => ({ pid, dest: '203.0.113.9' })),
    ], random),
    log: parts.flatMap((p) => p.log).sort(),
    hints: ['ハッシュが「正規ファイル一覧」にないものが偽物です。', ...parts.map((p) => p.hint)],
    clear: '本日の駆除、完了。「……また明日、お会いしましょう」',
    explain: parts.map((p) => p.explain),
  };
  const solution = parts.flatMap((p) => p.solution);
  // 通信の切断は1回でよい
  const deduped = solution.filter((step, i) => step[0] !== 'offline' || solution.findIndex((s) => s[0] === 'offline') === i);
  return { stage, solution: deduped, par: deduped.length };
}
