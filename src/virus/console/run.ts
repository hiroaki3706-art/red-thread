// コマンドプロンプト。読むだけの命令はここで答え、端末を変える命令は操作として返す。
import type { DeviceAction } from '../online/match';
import { nameOf } from '../rules';
import type { Stage, State, VFile, VStartup } from '../types';

export interface CommandResult {
  output: string[];
  action?: { name: DeviceAction; id: string };
}

export interface Access {
  /** ハッシュや署名が見られる */
  inspect: boolean;
}

const HELP = [
  'tasklist                        プロセス一覧',
  'netstat -ano                    通信中の接続と PID',
  'taskkill /PID <番号> /F          プロセスを終了',
  'pssuspend <番号>  / -r <番号>    一時停止 / 再開',
  'dir [/a]                        ファイル一覧（/a は隠しも表示）',
  'type <ファイル>                  中身を表示',
  'certutil -hashfile <ファイル>    ハッシュを表示',
  'del <ファイル>                   削除',
  'sfc /scanfile=<ファイル>         予備から修復',
  'reg query Run / schtasks /query  自動起動の一覧',
  'reg delete Run /v "<名前>"       自動起動を無効に',
  'schtasks /change /tn "<名前>" /disable',
  'ipconfig /release  / /renew      通信を切る / つなぐ',
  'shutdown /r                     再起動して確認',
  'cls                             画面を消す',
];

export const startupPath = (s: VStartup): string =>
  s.source === 'スタートアップ' ? `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\\${s.name}`
    : s.source === 'タスクスケジューラ' ? `\\Microsoft\\Windows\\${s.name}` : `BITS ジョブ「${s.name}」`;

/** 日本語は2文字分の幅なので、その分だけ空白を減らして列をそろえる */
const pad = (text: string, width: number) =>
  text + ' '.repeat(Math.max(1, width - Array.from(text).reduce((n, c) => n + (c.charCodeAt(0) > 0xff ? 2 : 1), 0)));
const fail = (text: string): CommandResult => ({ output: [text] });
const unquote = (text: string) => text.trim().replace(/^"(.*)"$/, '$1');

/** フルパスか、1つに決まるならファイル名だけでも指定できる */
function findFile(stage: Stage, state: State, raw: string): VFile | string {
  const target = unquote(raw).toLowerCase();
  if (!target) return 'ファイル名を指定してください。';
  const alive = stage.files.filter((f) => !state.deleted.includes(f.id));
  const full = (f: VFile) => `${f.folder}\\${nameOf(f, state.turns)}`.toLowerCase();
  const byPath = alive.filter((f) => full(f) === target);
  const found = byPath.length ? byPath : alive.filter((f) => nameOf(f, state.turns).toLowerCase() === target);
  if (!found.length) return `指定されたファイルが見つかりません。dir /a で確かめてください。`;
  if (found.length > 1) return ['同じ名前が複数あります。フルパスで指定してください。', ...found.map((f) => `  "${f.folder}\\${f.name}"`)].join('\n');
  return found[0];
}

function byPid(stage: Stage, state: State, raw: string) {
  return stage.procs.find((p) => p.pid === Number(raw) && state.procs[p.id] !== 'stopped');
}

export function runCommand(stage: Stage, state: State, line: string, access: Access): CommandResult {
  const input = line.trim();
  const [head = '', ...rest] = input.split(/\s+/);
  const args = rest.join(' ');
  const command = head.toLowerCase();
  const fileOf = (id: string) => stage.files.find((f) => f.id === id) as VFile;
  const onFile = (raw: string, then: (f: VFile) => CommandResult): CommandResult => {
    const found = findFile(stage, state, raw);
    return typeof found === 'string' ? fail(found) : then(found);
  };

  if (!command) return { output: [] };
  if (command === 'help') return { output: HELP };
  if (command === 'tasklist') {
    const rows = stage.procs.filter((p) => !p.cloaked && state.procs[p.id] !== 'stopped').map((p) =>
      `${pad(nameOf(fileOf(p.fileId), state.turns), 24)} ${String(p.pid).padStart(5)}  ${state.procs[p.id] === 'suspended' ? '中断' : '実行中'}`);
    return { output: ['イメージ名                 PID  状態', ...rows] };
  }
  if (command === 'netstat') {
    if (!state.online) return fail('接続はありません（ネットワークは切断されています）。');
    const rows = stage.procs.filter((p) => state.procs[p.id] !== 'stopped').flatMap((p) => {
      const dest = stage.connections?.find((c) => c.pid === p.pid)?.dest ?? (p.behavior === 'spy' ? '198.51.100.7:8443' : '');
      return dest ? [`  TCP  192.168.1.20:${49000 + (p.pid % 900)}  ${dest.padEnd(22)} ESTABLISHED  ${p.pid}`] : [];
    });
    return { output: ['  プロトコル ローカル アドレス   外部アドレス           状態         PID', ...rows] };
  }
  if (command === 'taskkill') {
    const pid = /\/pid\s+(\d+)/i.exec(args)?.[1];
    const proc = pid ? byPid(stage, state, pid) : undefined;
    if (!proc) return fail('エラー: そのプロセスは見つかりません。使い方: taskkill /PID 番号 /F');
    return { output: [], action: { name: 'kill', id: proc.id } };
  }
  if (command === 'pssuspend') {
    const resume = rest[0] === '-r';
    const proc = byPid(stage, state, rest[resume ? 1 : 0] ?? '');
    if (!proc) return fail('そのプロセスは見つかりません。使い方: pssuspend 番号（再開は -r 番号）');
    return { output: [], action: { name: resume ? 'resume' : 'suspend', id: proc.id } };
  }
  if (command === 'dir') {
    const all = /\/a/i.test(args);
    const shown = stage.files.filter((f) => !state.deleted.includes(f.id) && (all || !f.hidden));
    const folders = Array.from(new Set(shown.map((f) => f.folder))).sort();
    return { output: folders.flatMap((folder) => [`\n ${folder} のディレクトリ`,
      ...shown.filter((f) => f.folder === folder).map((f) => `  ${f.created}  ${f.hidden ? '[隠] ' : ''}${nameOf(f, state.turns)}`)]) };
  }
  if (command === 'type') return onFile(args, (f) => fail(f.content ?? '（テキストとして読めないファイルです）'));
  if (command === 'certutil') {
    if (!access.inspect) return fail('アクセスが拒否されました。ハッシュは調査担当に調べてもらってください。');
    const raw = args.replace(/^-hashfile\s*/i, '').replace(/\s+(sha256|md5)$/i, '');
    return onFile(raw, (f) => ({ output: [`SHA256 ハッシュ (${f.name}):`, `${state.repaired.includes(f.id) ? '修復済み' : f.hash}`, 'CertUtil: -hashfile コマンドは正常に完了しました。'] }));
  }
  if (command === 'del') {
    return onFile(args.replace(/^(\/[a-z]+\s+)+/i, ''), (f) => ({ output: [], action: { name: 'delete', id: f.id } }));
  }
  if (command === 'sfc') {
    const target = /\/scanfile=(.+)$/i.exec(args)?.[1];
    if (!target) return fail('使い方: sfc /scanfile=ファイル');
    return onFile(target, (f) => ({ output: [], action: { name: 'repair', id: f.id } }));
  }
  if ((command === 'reg' && rest[0] === 'query') || (command === 'schtasks' && /\/query/i.test(args))) {
    const rows = stage.startups.filter((s) => (command === 'reg') === (s.source === 'スタートアップ'))
      .map((s) => `  ${s.name}${state.disabled.includes(s.id) ? '（無効）' : ''}\n      → ${fileOf(s.fileId).folder}\\${fileOf(s.fileId).name}`);
    const jobs = command === 'schtasks' ? [] : stage.startups.filter((s) => s.source === 'ダウンロードジョブ');
    return { output: [command === 'reg' ? 'HKCU\\...\\CurrentVersion\\Run' : 'タスク名', ...(rows.length ? rows : ['  （なし）']), ...jobs.map(() => '※ ダウンロードジョブもあります（schtasks /query）')] };
  }
  if ((command === 'reg' && rest[0] === 'delete') || (command === 'schtasks' && /\/change/i.test(args))) {
    const name = unquote(/(?:\/v|\/tn)\s+("[^"]*"|\S+)/i.exec(args)?.[1] ?? '').toLowerCase();
    const entry = stage.startups.find((s) => s.name.toLowerCase() === name);
    if (!entry) return fail('指定された項目が見つかりません。名前に空白があるときは " " で囲んでください。');
    const off = state.disabled.includes(entry.id);
    const enable = /\/enable/i.test(args);
    if (off !== enable) return fail(off ? 'すでに無効です。' : 'すでに有効です。');
    return { output: [], action: { name: 'startup', id: entry.id } };
  }
  if (command === 'ipconfig') {
    const release = /\/release/i.test(args);
    if (!release && !/\/renew/i.test(args)) return { output: [`IPv4 アドレス . . : ${state.online ? '192.168.1.20' : '0.0.0.0（切断中）'}`] };
    if (release !== state.online) return fail(release ? 'すでに切断されています。' : 'すでに接続されています。');
    return { output: [], action: { name: 'network', id: '' } };
  }
  if (command === 'shutdown') return { output: [], action: { name: 'reboot', id: '' } };
  return fail(`'${head}' は、内部コマンドまたは外部コマンドとして認識されていません。help で一覧を表示します。`);
}
