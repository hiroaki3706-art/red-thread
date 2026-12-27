import type { Stage } from '../types';
import { APPDATA, MS, NONE, SYS, TEMP, explorer, file, hashList, memo, script } from './common';

export const BASIC_STAGES: Stage[] = [
  {
    title: '第1章：そっくりさん',
    brief: '昨夜から端末が重い。何かが1つ紛れ込んでいる。見つけて、二度と起動しないようにしてから「再起動して確認」を押そう。',
    greeting: 'はじめまして。新しい夜勤の方ですね。……私のことは、見つけられないと思いますよ。',
    taunt: 'そこではありません。',
    files: [
      explorer(),
      file('notepad', SYS, 'notepad.exe', 'system', MS, '03/12 09:00', '220 KB'),
      file('fake', TEMP, 'exp1orer.exe', 'malware', NONE, '12/26 23:47', '88 KB'),
      memo('memo', '引き継ぎ1.txt',
        '本物のWindowsの部品は C:\\Windows の下にいて、Microsoftの署名がある。\n名前だけなら、いくらでも似せられる。\n\n使用中のファイルは消せないから、先にプロセスを止めること。\n最後に自動起動の登録も掃除しておけ。'),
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
      '終了 → exp1orer.exe を削除 → 「Explorer Helper」を無効 → 再起動。',
    ],
    clear: '静かになった。……と思ったら、通知が1件。「次は、隠れることを覚えます」',
    explain: [
      '本物の explorer.exe にそっくりな名前（l を数字の 1 にした）で紛れていた。',
      '手がかりは、置き場所（Temp は一時置き場）と、署名がないこと。',
      'プロセスを止める → ファイルを消す → 自動起動を外す、が駆除の基本の3手。',
    ],
  },
  {
    title: '第2章：戻ってくる',
    brief: '消したはずのものが、再起動すると戻ってくる。誰が戻しているのかを突き止めよう。正規のファイルを消すと、やり直しになる。',
    greeting: '隠れることを覚えました。消してもいいですよ。どうせ朝には戻りますから。',
    taunt: 'おかえりなさい、と言ってください。',
    files: [
      explorer(),
      file('kbd', 'C:\\Program Files\\KeyWorks', 'kbd_hook.exe', 'app', 'KeyWorks Inc.', '04/02 14:11', '640 KB'),
      file('a', APPDATA, 'helper.exe', 'malware', NONE, '12/27 00:12', '132 KB'),
      file('bat', APPDATA, 'cleanup.bat', 'malware', NONE, '12/27 00:13', '1 KB', {
        content: script('rem 毎回おそうじします\ncopy %APPDATA%\\.cache\\sys.bak %APPDATA%\\helper.exe\nstart %APPDATA%\\helper.exe'),
      }),
      file('bak', `${APPDATA}\\.cache`, 'sys.bak', 'malware', NONE, '12/27 00:13', '132 KB', { hidden: true }),
      memo('memo', '引き継ぎ2.txt', '掃除係を名乗るやつほど、中身を読め。\n命令ファイルには、次にやることが全部書いてある。\n見えないファイルは、ファイル画面で「表示」にできる。'),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-kbd', fileId: 'kbd', pid: 3010 },
      { id: 'p-a', fileId: 'a', pid: 4120 },
    ],
    startups: [
      { id: 's-kbd', name: 'KeyWorks キーボード', source: 'スタートアップ', fileId: 'kbd' },
      { id: 's-bat', name: 'DailyCleanup', source: 'タスクスケジューラ', fileId: 'bat', restores: ['a'] },
    ],
    log: ['00:12 helper.exe が作成されました', '00:13 タスク「DailyCleanup」が登録されました'],
    hints: [
      '自動起動の「DailyCleanup」が動かしている cleanup.bat を読む。',
      'コピー元の sys.bak は隠しファイル。ファイル画面で「隠しファイルを表示」。',
      'helper.exe を終了して削除。cleanup.bat と sys.bak も削除し、DailyCleanup を無効にする。',
    ],
    clear: '掃除係は消えた。画面に一行残った。「一人では心細いので、友達を呼びます」',
    explain: [
      'タスク「DailyCleanup」が、再起動のたびに隠しファイル sys.bak から helper.exe を作り直していた。',
      '本体だけでなく、戻す仕組みと、戻すための予備まで消す必要があった。',
      'kbd_hook.exe は怪しい名前でも、署名があり、感染よりずっと前からある正規のソフトだった。',
    ],
  },
  {
    title: '第3章：二人組',
    brief: '今度は、終了させたその場で戻ってくる。2つの関係を見抜こう。',
    greeting: '紹介します。私と、私です。片方だけ消すなんて、ひどいことはできませんよ。',
    taunt: '言ったでしょう。一人にはしません。',
    files: [
      explorer(),
      file('svchost', SYS, 'svchost.exe', 'system', MS, '03/12 09:00', '56 KB'),
      file('a', APPDATA, 'svch0st.exe', 'malware', NONE, '12/27 00:21', '132 KB'),
      file('b', TEMP, 'winlogin32.exe', 'malware', NONE, '12/27 00:21', '132 KB'),
      memo('memo', '引き継ぎ3.txt', '2匹が互いを見張っている型がある。片方を消すと、もう片方がすぐ起こす。\n「終了」できないなら、まず「眠らせて」みろ。眠っているやつは、誰も起こせない。'),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-svchost', fileId: 'svchost', pid: 880 },
      { id: 'p-a', fileId: 'a', pid: 4520, guards: ['p-b'] },
      { id: 'p-b', fileId: 'b', pid: 4536, guards: ['p-a'] },
    ],
    startups: [{ id: 's-a', name: 'Service Host', source: 'スタートアップ', fileId: 'a' }],
    log: ['00:21 svch0st.exe が作成されました', '00:21 winlogin32.exe が作成されました'],
    hints: [
      '2つのプロセスは互いを起こし合う。「終了」以外の操作がある。',
      '一時停止中のプロセスは、相手を起こせない。',
      '片方を一時停止 → もう片方を終了 → 眠らせた方を終了。ファイル2つを削除して Service Host を無効。',
    ],
    clear: '二人組は消えた。「……名前を似せるのは、もうやめます。次は身分を偽ります」',
    explain: [
      '2匹は、相手が終了すると起こし直す見張り役どうしだった。',
      '一時停止すると見張れないので、その間に片方を消せた。',
      'svchost.exe（本物）と svch0st.exe（数字の 0）の見分けは、第1章の応用。',
    ],
  },
  {
    title: '第4章：偽の身分証',
    brief: '署名を偽造するウイルスだ。表示をうのみにできない。何と照らし合わせればいい？',
    greeting: '今夜の私は、Microsoft の社員です。名札もあります。疑うなんて失礼ですよ。',
    taunt: '名札を見なかったんですか。',
    files: [
      explorer(),
      file('lsass', SYS, 'lsass.exe', 'system', MS, '03/12 09:00', '60 KB', { hash: 'C409' }),
      file('upd', SYS, 'wuauclt.exe', 'system', MS, '12/27 00:40', '140 KB', { hash: '5E22' }),
      file('a', `${SYS}\\drivers`, 'dllhost.exe', 'malware', MS, '12/27 00:31', '21 KB', { hash: '9B0D' }),
      file('b', APPDATA, 'RuntimeBroker.exe', 'malware', MS, '12/27 00:31', '96 KB', { hash: 'F1A3' }),
      hashList(),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-lsass', fileId: 'lsass', pid: 640 },
      { id: 'p-upd', fileId: 'upd', pid: 3904 },
      { id: 'p-a', fileId: 'a', pid: 4712 },
      { id: 'p-b', fileId: 'b', pid: 4730 },
    ],
    startups: [
      { id: 's-a', name: 'HostService', source: 'スタートアップ', fileId: 'a' },
      { id: 's-b', name: 'Broker', source: 'タスクスケジューラ', fileId: 'b' },
    ],
    log: ['00:31 2つのファイルが作成されました', '00:40 Windows Update が wuauclt.exe を更新しました'],
    hints: [
      '「正規ファイル一覧」の置き場所とハッシュを、プロパティと照らし合わせる。',
      '新しい日付でも、一覧と一致すれば本物。偽物は2つ。',
      'drivers の dllhost.exe と Roaming の RuntimeBroker.exe を終了して削除し、自動起動2件を無効。',
    ],
    clear: '偽の名札は剥がれた。「見た目で負けるなら、家族を作ります」',
    explain: [
      '署名の表示は偽造されていた。',
      '置き場所と、ハッシュ（中身の指紋）が一覧と違うものが偽物だった。',
      'wuauclt.exe は感染より後の日付でも、ハッシュが一致する正規の更新だった。',
    ],
  },
];
