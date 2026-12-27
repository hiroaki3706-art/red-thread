import type { Stage, VFile } from './types';

const SYS = 'C:\\Windows\\System32';
const TEMP = 'C:\\Users\\night\\AppData\\Temp';
const APPDATA = 'C:\\Users\\night\\AppData\\Roaming';
const DOCS = 'C:\\Users\\night\\Documents';
const MS = 'Microsoft Windows';

const file = (
  id: string, folder: string, name: string, kind: VFile['kind'], signer: string, created: string, size: string,
  extra: Partial<VFile> = {},
): VFile => ({ id, folder, name, kind, signer, created, size, hash: '—', ...extra });

export const STAGES: Stage[] = [
  {
    title: '第1章：そっくりさん',
    brief: '昨夜から端末が重い。何かが1つ紛れ込んでいる。見つけて、二度と起動しないようにしてから「再起動して確認」を押そう。',
    files: [
      file('explorer', 'C:\\Windows', 'explorer.exe', 'system', MS, '03/12 09:00', '5,120 KB'),
      file('notepad', SYS, 'notepad.exe', 'system', MS, '03/12 09:00', '220 KB'),
      file('fake', TEMP, 'exp1orer.exe', 'malware', '署名なし', '12/26 23:47', '88 KB'),
      file('memo', DOCS, '引き継ぎ.txt', 'data', '—', '12/20 18:00', '1 KB', {
        content: '本物のWindowsの部品は C:\\Windows の下にいて、Microsoftの署名がある。\n名前だけなら、いくらでも似せられる。\n\n使用中のファイルは消せないから、先にプロセスを止めること。\n消しても自動起動に登録が残っていると気持ちが悪い。掃除しておけ。',
      }),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-notepad', fileId: 'notepad', pid: 2210 },
      { id: 'p-fake', fileId: 'fake', pid: 1240 },
    ],
    startups: [{ id: 's-fake', name: 'Explorer Helper', source: 'スタートアップ', fileId: 'fake' }],
    log: ['23:47 ダウンロードしたファイルが実行されました'],
    hints: [
      'タスクマネージャーの名前をよく見る。1文字だけ違うものがある。',
      '偽物は exp1orer.exe（エルではなく数字の1）。終了してから、ファイルを削除する。',
      '終了 → ファイル画面で exp1orer.exe を削除 → 自動起動の「Explorer Helper」を無効 → 再起動。',
    ],
    explain: [
      'ウイルスは本物の explorer.exe にそっくりな名前（l を数字の 1 にした）で紛れていた。',
      '見分ける手がかりは、置き場所（Temp は一時置き場）と、署名がないこと。',
      'プロセスを止める → ファイルを消す → 自動起動の登録を外す、が駆除の基本の3手。',
    ],
    clear: '静かになった。……と思ったら、通知が1件。「次は、もう少し上手に隠れます」',
  },
  {
    title: '第2章：消しても蘇る',
    brief: '今度のウイルスは、終了させても戻ってくる。なぜ戻るのかを突き止めよう。正規のファイルを消すと、やり直しになる。',
    files: [
      file('explorer', 'C:\\Windows', 'explorer.exe', 'system', MS, '03/12 09:00', '5,120 KB'),
      file('svchost', SYS, 'svchost.exe', 'system', MS, '03/12 09:00', '56 KB'),
      file('kbd', 'C:\\Program Files\\KeyWorks', 'kbd_hook.exe', 'app', 'KeyWorks Inc.', '04/02 14:11', '640 KB'),
      file('a', APPDATA, 'svch0st.exe', 'malware', '署名なし', '12/27 00:12', '132 KB'),
      file('b', TEMP, 'winlogin32.exe', 'malware', '署名なし', '12/27 00:12', '132 KB'),
      file('bat', APPDATA, 'cleanup.bat', 'malware', '署名なし', '12/27 00:13', '1 KB', {
        content: '［自動命令ファイル。copy は「左のファイルを右の場所へ複製」、start は「起動」］\n\n@echo off\nrem 毎回おそうじします\ncopy /y %APPDATA%\\.cache\\sys.bak %APPDATA%\\svch0st.exe\ncopy /y %APPDATA%\\.cache\\sys.bak %TEMP%\\winlogin32.exe\nstart %APPDATA%\\svch0st.exe',
      }),
      file('bak', `${APPDATA}\\.cache`, 'sys.bak', 'malware', '署名なし', '12/27 00:13', '132 KB', { hidden: true }),
      file('memo', DOCS, '引き継ぎ2.txt', 'data', '—', '12/21 02:30', '1 KB', {
        content: '2匹が互いを見張っている型がある。片方を消すと、もう片方がすぐ起こす。\n「終了」できないなら、まず「眠らせて」みろ。眠っているやつは、誰も起こせない。\n\nそれと、掃除係を名乗るやつほど中身を読め。',
      }),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-svchost', fileId: 'svchost', pid: 880 },
      { id: 'p-kbd', fileId: 'kbd', pid: 3010 },
      { id: 'p-a', fileId: 'a', pid: 4120, guards: ['p-b'] },
      { id: 'p-b', fileId: 'b', pid: 4136, guards: ['p-a'] },
    ],
    startups: [
      { id: 's-kbd', name: 'KeyWorks キーボード', source: 'スタートアップ', fileId: 'kbd' },
      { id: 's-bat', name: 'DailyCleanup', source: 'タスクスケジューラ', fileId: 'bat', restores: ['a', 'b'] },
    ],
    log: ['00:12 svch0st.exe が作成されました', '00:12 winlogin32.exe が作成されました', '00:13 タスク「DailyCleanup」が登録されました'],
    hints: [
      '2つのプロセスは互いを起こし合う。「一時停止」中のプロセスは、相手を起こせない。',
      '再起動で戻ってくるのはタスク「DailyCleanup」の仕業。cleanup.bat の中身を読むと、コピー元が分かる（隠しファイル）。',
      '片方を一時停止 → もう片方を終了 → 眠らせた方を終了。svch0st.exe・winlogin32.exe・cleanup.bat・隠しの sys.bak を削除して、DailyCleanup を無効にする。',
    ],
    explain: [
      '2匹は、相手が終了すると起こし直す見張り役どうしだった。一時停止すると見張れないので、その間に片方を消せた。',
      '再起動で戻ったのは、タスク「DailyCleanup」が隠しファイル sys.bak から2匹をコピーし直していたから。',
      'kbd_hook.exe は怪しい名前でも、署名があり、感染よりずっと前からある正規のキーボードソフトだった。',
    ],
    clear: '掃除係は消えた。画面に一行だけ残った。「名前を似せるのはやめます。今度は署名ごと真似します」',
  },
  {
    title: '第3章：嘘をつくウイルス',
    brief: '署名を偽造するウイルスだ。表示をうのみにできない。間違った順番で止めると、ファイルを人質に取られる。',
    files: [
      file('explorer', 'C:\\Windows', 'explorer.exe', 'system', MS, '03/12 09:00', '5,120 KB', { hash: '7A1F' }),
      file('lsass', SYS, 'lsass.exe', 'system', MS, '03/12 09:00', '60 KB', { hash: 'C409' }),
      file('upd', SYS, 'wuauclt.exe', 'system', MS, '12/27 00:40', '140 KB', { hash: '5E22' }),
      file('mom', `${SYS}\\drivers`, 'dllhost.exe', 'malware', MS, '12/27 00:31', '21 KB', { hash: '9B0D' }),
      file('c1', SYS, 'conhosts.exe', 'malware', MS, '12/27 00:31', '96 KB', { hash: 'F1A3' }),
      file('c2', APPDATA, 'RuntimeBroker.exe', 'malware', MS, '12/27 00:31', '96 KB', { hash: 'F1A3' }),
      file('vbs', APPDATA, 'OneDriveSync.vbs', 'malware', MS, '12/27 00:32', '2 KB', {
        content: "［自動命令ファイル。' で始まる行は作者のメモ］\n\n' 同期ツール\n' 起動のたびに HostService の自動起動を登録し直す",
      }),
      file('list', DOCS, '正規ファイル一覧.txt', 'data', '—', '12/22 10:00', '1 KB', {
        content: '名前 / 置き場所 / ハッシュ\nexplorer.exe  C:\\Windows  7A1F\nlsass.exe     System32    C409\ndllhost.exe   System32    2D77\nconhost.exe   System32    84BE\nRuntimeBroker.exe System32 61C0\nwuauclt.exe   System32    5E22（12/27の更新版）\n\nハッシュは中身の指紋だ。署名の表示は騙せても、これは騙せない。',
      }),
      file('memo', DOCS, '引き継ぎ3.txt', 'data', '—', '12/23 03:00', '1 KB', {
        content: '親を持つ型に気をつけろ。子が残っているのに親を殺すと、子が暴れる。\n子は、親が起きている限り何度でも生まれる。\n\n……眠らせ方は、もう知っているな。',
      }),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-lsass', fileId: 'lsass', pid: 640 },
      { id: 'p-upd', fileId: 'upd', pid: 3904 },
      { id: 'p-mom', fileId: 'mom', pid: 4412, guards: ['p-c1', 'p-c2'], deadman: ['p-c1', 'p-c2'] },
      { id: 'p-c1', fileId: 'c1', pid: 5120 },
      { id: 'p-c2', fileId: 'c2', pid: 5136 },
    ],
    startups: [
      { id: 's-host', name: 'HostService', source: 'スタートアップ', fileId: 'mom' },
      { id: 's-vbs', name: 'OneDrive Sync', source: 'タスクスケジューラ', fileId: 'vbs', enables: ['s-host'] },
    ],
    log: [
      '00:31 PID 4412 (dllhost.exe) が作成されました',
      '00:31 PID 4412 が PID 5120 を生成',
      '00:31 PID 4412 が PID 5136 を生成',
      '00:40 Windows Update が wuauclt.exe を更新しました',
    ],
    hints: [
      '署名は当てにならない。「正規ファイル一覧」の置き場所とハッシュを、プロパティと照らし合わせる。新しくても一覧と一致すれば正規。',
      'イベントログを見ると、親は PID 4412。親を一時停止すれば子は生まれず、子から先に安全に終了できる。',
      '親を一時停止 → 子2つを終了 → 親を終了 → dllhost(drivers)・conhosts・RuntimeBroker(Roaming)・OneDriveSync.vbs を削除 → 自動起動2件を無効。',
    ],
    explain: [
      'ウイルスは署名の表示を偽造していた。ハッシュ（中身の指紋）と置き場所が一覧と違うものが偽物。',
      'PID 4412 が親。子を何度でも生み直すうえ、子がいるうちに親を終了すると暴れる。だから「親を眠らせる → 子を消す → 親を消す」。',
      'OneDriveSync.vbs は、外した自動起動を登録し直す係だった。これも消さないと戻ってくる。',
    ],
    clear: '全プロセス正常。最後の通知が届いた。「参りました。あなたを、この端末の管理者と認めます」',
  },
];

export const GLOSSARY: [string, string][] = [
  ['プロセス', '今動いているプログラム。止めてもファイルは残る。'],
  ['PID', 'プロセスの背番号。イベントログではこの番号で呼ばれることがある。'],
  ['一時停止', '終了させずに眠らせる。眠っている間は何もできない。'],
  ['自動起動', '再起動した時に、勝手に動き出すものの登録。「スタートアップ」と「タスクスケジューラ」がある。'],
  ['署名', '作った会社の名札。ないものは怪しい。'],
  ['ハッシュ', 'ファイルの中身の指紋。中身が違えば値も違う。'],
  ['隠しファイル', '普段は一覧に出ないファイル。ファイル画面のチェックで表示できる。'],
  ['System32 / AppData / Temp', 'System32 は Windows の部品置き場。AppData はアプリの個人用置き場で、Temp はその一時置き場。'],
];
