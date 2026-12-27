import type { Stage } from '../types';
import { APPDATA, MS, NONE, SYS, TEMP, explorer, file, hashList, memo, script } from './common';

export const ADVANCED_STAGES: Stage[] = [
  {
    title: '第5章：親と子',
    brief: '1つの親が、子を生み続けている。順番を間違えると、ファイルを人質に取られる。',
    greeting: '子供たちを紹介します。私がいなくなったら、この子たちは何をするか分かりません。',
    taunt: '子供の前で、なんてことを。',
    files: [
      explorer(),
      file('mom', `${SYS}\\drivers`, 'dllhost.exe', 'malware', MS, '12/27 00:31', '21 KB', { hash: '9B0D' }),
      file('c1', SYS, 'conhosts.exe', 'malware', MS, '12/27 00:31', '96 KB', { hash: 'F1A3' }),
      file('c2', APPDATA, 'RuntimeBroker.exe', 'malware', MS, '12/27 00:31', '96 KB', { hash: 'F1A3' }),
      hashList(),
      memo('memo', '引き継ぎ5.txt', '親を持つ型に気をつけろ。子が残っているのに親を終了すると、子が暴れる。\n子は、親が起きている限り何度でも生まれる。\n\n……眠らせ方は、もう知っているな。'),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-mom', fileId: 'mom', pid: 4412, guards: ['p-c1', 'p-c2'], deadman: ['p-c1', 'p-c2'] },
      { id: 'p-c1', fileId: 'c1', pid: 5120 },
      { id: 'p-c2', fileId: 'c2', pid: 5136 },
    ],
    startups: [{ id: 's-mom', name: 'HostService', source: 'スタートアップ', fileId: 'mom' }],
    log: ['00:31 PID 4412 (dllhost.exe) が作成されました', '00:31 PID 4412 が PID 5120 を生成', '00:31 PID 4412 が PID 5136 を生成'],
    hints: [
      'イベントログで、どの PID が親かを調べる。',
      '親は PID 4412。親を一時停止すれば、子は生まれない。',
      '親を一時停止 → 子2つを終了 → 親を終了 → 3ファイルを削除して HostService を無効。',
    ],
    clear: '家族は静かになった。「私がいなくても、手紙が代わりに働いてくれます」',
    explain: [
      'PID 4412 が親で、子を何度でも生み直していた。',
      '子がいるうちに親を終了すると暴れるので、「親を眠らせる → 子を消す → 親を消す」の順。',
      '親が眠っていれば、子の終了も安全だった。',
    ],
  },
  {
    title: '第6章：書き置き',
    brief: '自動起動がいくつもある。外しても、再起動すると別の何かが登録し直す。中身を読んで、仲間を全部洗い出そう。',
    greeting: '私は書き置きが得意です。どれが私の字か、当ててみてください。',
    taunt: '手紙は、ちゃんと最後まで読まないと。',
    files: [
      explorer(),
      file('a', TEMP, 'viewer.exe', 'malware', NONE, '12/27 01:02', '75 KB'),
      file('sync', APPDATA, 'OneDriveSync.vbs', 'malware', NONE, '12/27 01:03', '2 KB', {
        content: script("' 同期ツール\n' Photo Viewer の自動起動を登録し直す\n' Font Cache の自動起動も登録し直す"),
      }),
      file('font', APPDATA, 'fontcache.bat', 'malware', NONE, '12/27 01:03', '1 KB', {
        content: script('rem フォントの準備\nrem OneDrive Sync の自動起動を登録し直す'),
      }),
      file('backup', 'C:\\Program Files\\NightTools', 'delete_old_logs.bat', 'app', 'NightTools', '05/10 09:00', '1 KB', {
        content: script('rem 30日より古い作業記録を削除する（管理部設定）'),
      }),
      file('audio', 'C:\\Program Files\\AudioCo', 'audio_agent.exe', 'app', 'AudioCo Ltd.', '03/20 11:00', '410 KB'),
      memo('memo', '引き継ぎ6.txt', '名前は何とでも付けられる。「削除」と書いてあっても味方のことがあるし、「同期」と書いてあっても敵のことがある。\n判断は中身でしろ。正規の登録まで外すと、仕事に支障が出る。'),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-audio', fileId: 'audio', pid: 2440 },
      { id: 'p-a', fileId: 'a', pid: 4990 },
    ],
    startups: [
      { id: 's-audio', name: 'Audio Agent', source: 'スタートアップ', fileId: 'audio' },
      { id: 's-log', name: 'Delete Old Logs', source: 'タスクスケジューラ', fileId: 'backup' },
      { id: 's-a', name: 'Photo Viewer', source: 'スタートアップ', fileId: 'a' },
      { id: 's-sync', name: 'OneDrive Sync', source: 'タスクスケジューラ', fileId: 'sync', enables: ['s-a', 's-font'] },
      { id: 's-font', name: 'Font Cache', source: 'タスクスケジューラ', fileId: 'font', enables: ['s-sync'] },
    ],
    log: ['01:02 viewer.exe が作成されました', '01:03 タスクが2件登録されました'],
    hints: [
      '自動起動を1件ずつ「調べる」。命令ファイルは中身を読む。',
      '怪しいのは Photo Viewer、OneDrive Sync、Font Cache の3件。後ろの2つは互いを登録し直す。',
      'viewer.exe を終了し、viewer.exe・OneDriveSync.vbs・fontcache.bat を削除。3件を無効にする。',
    ],
    clear: '書き置きはもうない。「この端末の中には、ですけどね」',
    explain: [
      '2つの命令ファイルが、お互いと本体の自動起動を登録し直していた。',
      '1つでも残ると全部戻るので、まとめて外してファイルも消す必要があった。',
      'Delete Old Logs は物騒な名前でも、署名のある正規の掃除タスクだった。',
    ],
  },
  {
    title: '第7章：外からの手',
    brief: '消した瞬間に、同じファイルがまた現れる。端末の中に、戻している者はいないように見える。',
    greeting: '今夜は外に部屋を借りました。何度消しても、すぐに引っ越してきます。',
    taunt: 'また届きましたよ。受け取りのサインをどうぞ。',
    files: [
      explorer(),
      file('svchost', SYS, 'svchost.exe', 'system', MS, '03/12 09:00', '56 KB'),
      file('miner', TEMP, 'chrome_update.exe', 'malware', NONE, '12/27 01:40', '2,048 KB'),
      memo('memo', '引き継ぎ7.txt', 'ダウンロードジョブってのは、外から荷物を取り寄せる予約だ。\n通信中の予約は、こっちから触れない。\n\n電話なら、線を抜けば切れるだろう？'),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-svchost', fileId: 'svchost', pid: 880 },
      { id: 'p-miner', fileId: 'miner', pid: 5610 },
    ],
    startups: [{ id: 's-job', name: 'Update Job', source: 'ダウンロードジョブ', fileId: 'miner', fetches: ['miner'] }],
    log: ['01:40 「Update Job」が 203.0.113.9 から chrome_update.exe を取得しました'],
    hints: [
      'イベントログを読む。ファイルは外から届いている。',
      '右上の「ネットワーク」を切ると、取り寄せが止まり、予約も変更できる。',
      'ネットワーク切断 → Update Job を無効 → chrome_update.exe を終了して削除 → 再起動。',
    ],
    clear: '線は切れた。長い沈黙のあと、文字が打たれる。「……次が、最後です。全部使います」',
    explain: [
      'ダウンロードジョブが、外の場所から何度でも本体を取り寄せていた。',
      '先に通信を切ってから予約を外すと、もう戻らない。',
      '本物の現場でも、感染した端末はまずネットワークから切り離す。',
    ],
  },
  {
    title: '第8章：最後の1匹',
    brief: 'これまでの手口が全部入っている。中心には、暗証番号で守られた核がある。',
    greeting: '核には鍵をかけました。番号は、私がこの端末で生まれた時刻です。覚えているはずがありませんよね。',
    taunt: 'まだ私を分かっていませんね。',
    files: [
      explorer(),
      file('svchost', SYS, 'svchost.exe', 'system', MS, '03/12 09:00', '56 KB'),
      file('mom', `${SYS}\\drivers`, 'lsass.exe', 'malware', MS, '12/27 02:00', '24 KB', { hash: '11AC' }),
      file('child', SYS, 'conhosts.exe', 'malware', MS, '12/27 02:00', '96 KB', { hash: 'F1A3' }),
      file('w1', APPDATA, 'watch.exe', 'malware', NONE, '12/27 02:01', '40 KB'),
      file('w2', TEMP, 'watch2.exe', 'malware', NONE, '12/27 02:01', '40 KB'),
      file('core', APPDATA, 'heart.sys', 'malware', NONE, '12/27 02:02', '1 KB', {
        lock: '2347', content: '［保護されたファイル。削除には4桁の暗証番号が必要］',
      }),
      file('seed', `${APPDATA}\\.cache`, 'first_seen.tmp', 'malware', NONE, '12/26 23:47', '1 KB', {
        hidden: true, content: 'ここで目を覚ました。',
      }),
      hashList(),
    ],
    procs: [
      { id: 'p-explorer', fileId: 'explorer', pid: 1204 },
      { id: 'p-svchost', fileId: 'svchost', pid: 880 },
      { id: 'p-mom', fileId: 'mom', pid: 6001, guards: ['p-child'], deadman: ['p-child'] },
      { id: 'p-child', fileId: 'child', pid: 6002 },
      { id: 'p-w1', fileId: 'w1', pid: 6100, guards: ['p-w2'] },
      { id: 'p-w2', fileId: 'w2', pid: 6101, guards: ['p-w1'] },
    ],
    startups: [
      { id: 's-job', name: 'Telemetry', source: 'ダウンロードジョブ', fileId: 'w1', fetches: ['w1', 'w2'] },
      { id: 's-core', name: 'Heartbeat', source: 'タスクスケジューラ', fileId: 'core', restores: ['mom', 'child'] },
      { id: 's-mom', name: 'Local Security', source: 'スタートアップ', fileId: 'mom' },
    ],
    log: ['02:00 PID 6001 が PID 6002 を生成', '02:01 「Telemetry」が watch.exe と watch2.exe を取得しました', '02:02 heart.sys が保護されました'],
    hints: [
      '親子、二人組、ダウンロードジョブ。これまでの章の手順を順に使う。',
      '暗証番号は「この端末で最初に現れたウイルスの部品」の作成時刻。隠しファイルを探す。',
      '番号は 2347。通信を切る → 親を眠らせて子・親の順に終了 → 二人組は片方を眠らせる → 全部削除し、自動起動3件を無効。',
    ],
    clear: '心臓が止まった。最後の通知。「……参りました。あなたを、この端末の管理者と認めます。前の人にも、そう言いたかった」',
    explain: [
      '親子は親を眠らせ、二人組は片方を眠らせ、外からの取り寄せは通信を切って止めた。',
      '暗証番号は、最初に現れた隠しファイル first_seen.tmp の作成時刻 23:47。第1章でウイルスが入り込んだ時刻だった。',
      'ウイルスが待っていたのは、自分を最後まで読み解いてくれる管理者だった。',
    ],
  },
];
