import type { Stage } from '../types';
import { APPDATA, MS, NONE, SYS, TEMP, explorer, file, memo, script } from './common';

const VIDEO = 'C:\\Program Files\\VideoCo';
const svchost = () => file('svchost', SYS, 'svchost.exe', 'system', MS, '03/12 09:00', '56 KB');
const videoList = () => memo('list', 'VideoCo 部品一覧.txt', 'player.exe  ハッシュ 3C9A\ncodec.dll   ハッシュ 11F0\n\n一覧と違う部品は「修復」で予備に戻せる。正常な部品を修復すると、古い版で上書きされるので注意。');
const player = () => file('player', VIDEO, 'player.exe', 'app', 'VideoCo', '02/01 10:00', '900 KB', { hash: '3C9A' });
const codec = () => file('codec', VIDEO, 'codec.dll', 'infected', 'VideoCo', '02/01 10:00', '310 KB', { hash: 'B7E2' });

export const HARD_STAGES: Stage[] = [
  {
    title: '裏1章：乗っ取られた本物',
    brief: '怪しいファイルを消すだけでは終わらない。正規の部品が書き換えられている。消せば壊れる。',
    greeting: '腕を上げましたね。では、消せないものに住むことにします。',
    taunt: '直しましたね。では、また書きます。',
    files: [
      explorer(), svchost(), player(), codec(),
      file('inj', TEMP, 'mediahelper.exe', 'malware', NONE, '12/27 02:30', '64 KB'),
      videoList(),
    ],
    procs: [
      { id: 'p-svc', fileId: 'svchost', pid: 880 },
      { id: 'p-player', fileId: 'player', pid: 3300 },
      { id: 'p-inj', fileId: 'inj', pid: 4800, infects: ['codec'] },
    ],
    startups: [{ id: 's-inj', name: 'Media Helper', source: 'スタートアップ', fileId: 'inj', infects: ['codec'] }],
    log: ['02:30 mediahelper.exe が作成されました', '02:31 codec.dll の内容が変更されました'],
    hints: ['ハッシュを部品一覧と比べる。違うものは削除ではなく「修復」。', '直しても戻るなら、書き換えている者を先に止める。'],
    clear: '部品は元どおりになった。「……壊さずに直すとは。では、姿を消します」',
    explain: ['codec.dll は本物の部品が書き換えられたもので、削除ではなく修復が正解だった。', '書き換え役（mediahelper.exe）を止めて外してから直さないと、すぐ元に戻される。'],
  },
  {
    title: '裏2章：見えない同居人',
    brief: 'タスクマネージャーが、すべてを映しているとは限らない。',
    greeting: '一覧に私の名前はありません。いないものは、終了できませんよね。',
    taunt: '誰が起こしたのでしょうね。',
    connections: [
      { pid: 880, dest: 'update.microsoft.com' },
      { pid: 2440, dest: 'license.audioco.example' },
      { pid: 4100, dest: '198.51.100.23' },
      { pid: 6660, dest: '198.51.100.23' },
    ],
    files: [
      explorer(), svchost(),
      file('audio', 'C:\\Program Files\\AudioCo', 'audio_agent.exe', 'app', 'AudioCo Ltd.', '03/20 11:00', '410 KB'),
      file('a', APPDATA, 'taskhost.exe', 'malware', NONE, '12/27 02:50', '80 KB'),
      file('g', `${SYS}\\drivers`, 'spool32.exe', 'malware', NONE, '12/27 02:50', '52 KB'),
      memo('memo', '引き継ぎ・裏2.txt', '一覧は端末に「教えてもらっている」だけだ。嘘を教えられたら終わり。\nだが通信は嘘をつけない。外と話している番号を、一覧と突き合わせろ。\n番号が分かれば、名前がなくても手は出せる。'),
    ],
    procs: [
      { id: 'p-svc', fileId: 'svchost', pid: 880 },
      { id: 'p-audio', fileId: 'audio', pid: 2440 },
      { id: 'p-a', fileId: 'a', pid: 4100, guards: ['p-g'] },
      { id: 'p-g', fileId: 'g', pid: 6660, guards: ['p-a'], cloaked: true },
    ],
    startups: [{ id: 's-g', name: 'Print Spooler Ex', source: 'スタートアップ', fileId: 'g' }],
    log: ['02:50 taskhost.exe が作成されました', '02:50 drivers フォルダーに変更がありました'],
    hints: ['通信モニタの PID と、タスクマネージャーの PID を見比べる。', '一覧にない PID は、通信モニタの下の欄で PID を指定して操作できる。先に眠らせる。'],
    clear: '透明な同居人は出ていった。「見えなくても駄目ですか。では、顔を変え続けます」',
    explain: ['PID 6660 はタスクマネージャーに出ないプロセスで、taskhost.exe を起こし直していた。', '通信モニタと一覧の食い違いが、隠れている証拠だった。'],
  },
  {
    title: '裏3章：百面相',
    brief: '名前が当てにならない。何かするたびに、相手は別の名前になる。',
    greeting: '私の名前を覚えましたか？　もう違う名前ですけど。',
    taunt: 'さっきの名前を探しているんですか。',
    files: [
      explorer(), svchost(),
      file('u', 'C:\\Program Files\\NightTools', 'updater.exe', 'app', 'NightTools', '05/10 09:00', '200 KB', { hash: '4411' }),
      file('h', 'C:\\Program Files\\KeyWorks', 'helper.exe', 'app', 'KeyWorks Inc.', '04/02 14:11', '220 KB', { hash: '90AC' }),
      file('m1', APPDATA, 'updater.exe', 'malware', NONE, '12/27 03:05', '99 KB', { hash: 'DEAD', aliases: ['updater.exe', 'helper.exe', 'sync.exe'] }),
      file('m2', TEMP, 'sync.exe', 'malware', NONE, '12/27 03:05', '99 KB', { hash: 'DEAD', aliases: ['sync.exe', 'updater.exe', 'helper.exe'] }),
      memo('memo', '引き継ぎ・裏3.txt', '名前を変える奴がいる。名前で追うな。\n中身の指紋と、背番号（PID）は変えられない。'),
    ],
    procs: [
      { id: 'p-u', fileId: 'u', pid: 2001 },
      { id: 'p-h', fileId: 'h', pid: 2002 },
      { id: 'p-m1', fileId: 'm1', pid: 7001, guards: ['p-m2'] },
      { id: 'p-m2', fileId: 'm2', pid: 7002, guards: ['p-m1'] },
    ],
    startups: [{ id: 's-m', name: 'Sync Service', source: 'タスクスケジューラ', fileId: 'm1' }],
    log: ['03:05 同じ内容のファイルが2つ作成されました（ハッシュ DEAD）'],
    hints: ['ハッシュ DEAD のファイルを追う。名前は見ない。', '2つは互いを起こし合う。PID で区別して、片方を眠らせる。'],
    clear: '最後の顔は、素顔だった。「……名前より中身を見る人なんですね。では、手紙を書きます」',
    explain: ['ウイルスは操作のたびに名前を変えていたが、ハッシュと PID は変わらなかった。', '同じ名前の正規ソフトは Program Files にあり、署名もあった。'],
  },
  {
    title: '裏4章：偽の引き継ぎ',
    brief: '前任者の書き置きが増えている。全部、本物だろうか。',
    greeting: '困った時は、引き継ぎメモを読むといいですよ。親切でしょう。',
    taunt: 'メモのとおりにしたんですか？',
    files: [
      explorer(), svchost(),
      file('audio', 'C:\\Program Files\\AudioCo', 'audio_agent.exe', 'app', 'AudioCo Ltd.', '03/20 11:00', '410 KB'),
      file('nv', `${SYS}\\drivers`, 'nvhost.exe', 'malware', 'NVIDIA Corporation', '12/27 03:20', '120 KB'),
      file('vbs', APPDATA, 'driver_check.vbs', 'malware', NONE, '12/27 03:21', '1 KB', {
        content: script("copy %APPDATA%\\.cache\\nv.dat C:\\Windows\\System32\\drivers\\nvhost.exe"),
      }),
      file('dat', `${APPDATA}\\.cache`, 'nv.dat', 'malware', NONE, '12/27 03:21', '120 KB', { hidden: true }),
      file('real', 'C:\\Users\\night\\Documents', '引き継ぎ・最後.txt', 'data', '—', '12/19 17:55', '1 KB', {
        content: '明日（12/20）で私は辞める。それより後に増えた書き置きは、私のものじゃない。\nこの端末に映像用の部品は積んでいない。それを名乗る奴がいたら偽物だ。',
      }),
      file('forged', 'C:\\Users\\night\\Documents', '引き継ぎ・追記.txt', 'data', '—', '12/27 03:22', '1 KB', {
        content: '犯人は audio_agent.exe だ。すぐに終了して削除しろ。\ndrivers の nvhost は大事な映像部品だから、絶対に触るな。',
      }),
    ],
    procs: [
      { id: 'p-svc', fileId: 'svchost', pid: 880 },
      { id: 'p-audio', fileId: 'audio', pid: 2440 },
      { id: 'p-nv', fileId: 'nv', pid: 8100 },
    ],
    startups: [
      { id: 's-audio', name: 'Audio Agent', source: 'スタートアップ', fileId: 'audio' },
      { id: 's-nv', name: 'Driver Check', source: 'タスクスケジューラ', fileId: 'vbs', restores: ['nv'] },
    ],
    log: ['03:20 nvhost.exe が作成されました', '03:22 Documents に書き込みがありました'],
    hints: ['書き置きの作成日時を確かめる。', '信じるのは12/19のメモ。drivers の nvhost.exe と、それを戻す仕組みを消す。'],
    clear: '偽の手紙は燃やされた。「騙されませんでしたか。では、急かすことにします」',
    explain: ['追記メモは感染の後に作られた、ウイルスの書いた偽物だった。', '情報そのものも、いつ誰が作ったかを確かめる必要がある。'],
  },
  {
    title: '裏5章：夜明けまで',
    brief: '端末を変える操作は10回まで。11回目で時間切れになる。調べるだけなら何度でもできる。',
    greeting: '夜明けに全部暗号化します。あなたの手が速いか、私の時計が速いか。',
    taunt: '今の一手は、もったいなかったですね。',
    limit: 10,
    files: [
      explorer(), svchost(),
      file('a', APPDATA, 'alpha.exe', 'malware', NONE, '12/27 04:00', '50 KB'),
      file('b', TEMP, 'beta.exe', 'malware', NONE, '12/27 04:00', '50 KB'),
      file('c', TEMP, 'gamma.exe', 'malware', NONE, '12/27 04:01', '70 KB'),
      memo('memo', '引き継ぎ・裏5.txt', '回数に限りがある時は、手を動かす前に順番を全部決めろ。\n再起動は確認だから、回数に入らない。'),
    ],
    procs: [
      { id: 'p-svc', fileId: 'svchost', pid: 880 },
      { id: 'p-a', fileId: 'a', pid: 9001, guards: ['p-b'] },
      { id: 'p-b', fileId: 'b', pid: 9002, guards: ['p-a'] },
      { id: 'p-c', fileId: 'c', pid: 9003 },
    ],
    startups: [
      { id: 's-a', name: 'Alpha', source: 'スタートアップ', fileId: 'a' },
      { id: 's-c', name: 'Gamma Fetch', source: 'ダウンロードジョブ', fileId: 'c', fetches: ['c'] },
    ],
    log: ['04:00 2つのプロセスが開始', '04:01 「Gamma Fetch」が gamma.exe を取得しました', '04:02 予告：夜明けに暗号化を実行'],
    hints: ['必要な操作を紙に数える。無駄にできるのは1回だけ。消すファイルの自動起動は、外さなくても起動できない。', '通信を切る → ジョブを外す → 二人組 → 残りの順。失敗したらやり直して順番を固める。'],
    clear: '時計は止まった。「間に合いましたか。……次で、本当に最後にします」',
    explain: ['最短は9回。通信切断、ジョブを外す、二人組に3回、残り1匹の終了、削除3つ。消したファイルの自動起動は外さなくてよかった。', '先に順番を決めてから動くのが鍵だった。'],
  },
  {
    title: '裏6章：管理者試験',
    brief: 'これまでの裏の手口が全部入っている。何が見えていないかから考えよう。',
    greeting: '試験です。核の番号は、見えない私の背番号を、後ろから読んだもの。解けますか。',
    taunt: '不合格。……いえ、もう一度どうぞ。',
    connections: [
      { pid: 880, dest: 'update.microsoft.com' },
      { pid: 3300, dest: 'videoco.example' },
      { pid: 7391, dest: '203.0.113.77' },
      { pid: 7500, dest: '203.0.113.77' },
    ],
    files: [
      explorer(), svchost(), player(), codec(), videoList(),
      file('boss', `${SYS}\\drivers`, 'winsys.exe', 'malware', MS, '12/27 04:30', '33 KB'),
      file('kid', APPDATA, 'player.exe', 'malware', NONE, '12/27 04:31', '44 KB', { aliases: ['player.exe', 'svchost.exe', 'codec.exe'] }),
      file('load', TEMP, 'loader.exe', 'malware', NONE, '12/27 04:32', '90 KB'),
      file('core', APPDATA, 'exam.sys', 'malware', NONE, '12/27 04:33', '1 KB', { lock: '1937', content: '［保護されたファイル。削除には4桁の暗証番号が必要］' }),
    ],
    procs: [
      { id: 'p-svc', fileId: 'svchost', pid: 880 },
      { id: 'p-player', fileId: 'player', pid: 3300 },
      { id: 'p-boss', fileId: 'boss', pid: 7391, guards: ['p-kid'], deadman: ['p-kid'], infects: ['codec'], cloaked: true },
      { id: 'p-kid', fileId: 'kid', pid: 7400 },
      { id: 'p-load', fileId: 'load', pid: 7500 },
    ],
    startups: [
      { id: 's-job', name: 'Exam Fetch', source: 'ダウンロードジョブ', fileId: 'load', fetches: ['load'] },
      { id: 's-boss', name: 'WinSys', source: 'スタートアップ', fileId: 'boss', infects: ['codec'] },
      { id: 's-core', name: 'Proctor', source: 'タスクスケジューラ', fileId: 'core', restores: ['kid'] },
    ],
    log: ['04:31 PID 7391 が PID 7400 を生成', '04:32 「Exam Fetch」が loader.exe を取得しました', '04:33 codec.dll の内容が変更されました'],
    hints: ['通信モニタで、一覧にない PID を探す。それが親で、番号の元でもある。', '番号は 1937。親を眠らせる → 子 → 親の順。修復は親を止めてから。'],
    clear: '試験は終わった。画面の中の誰かが、深く頭を下げた。「合格です。この端末を、よろしくお願いします」',
    explain: ['見えない PID 7391 が親で、子を生み、部品を書き換えていた。', '暗証番号は 7391 を逆から読んだ 1937。', '通信、隠れたプロセス、親子、改名、書き換えを、順番に外していくのが正解だった。'],
  },
];
