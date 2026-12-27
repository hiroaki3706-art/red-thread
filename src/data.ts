import type { LoreLog, NightDef, Text, ToolDef, ToolId, UpgradeDef, UpgradeId } from './types';

export const TOOLS: Record<ToolId, ToolDef> = {
  kill: {
    id: 'kill', key: '1', name: 'TASK KILL', icon: '⚡', cost: 25, cooldown: 2, targeting: true,
    desc: ['次にクリックした怪異に1ダメージ', 'Deal 1 damage to the next anomaly you click'],
  },
  freeze: {
    id: 'freeze', key: '2', name: 'FREEZE.EXE', icon: '❄️', cost: 30, cooldown: 8, targeting: false,
    desc: ['全怪異を5秒間凍結する', 'Freeze every anomaly for 5 seconds'],
  },
  firewall: {
    id: 'firewall', key: '3', name: 'FIREWALL', icon: '🛡️', cost: 35, cooldown: 11, targeting: false,
    desc: ['RAMを18%回復し、4秒間ダメージを遮断', 'Restore 18% RAM and block damage for 4 seconds'],
  },
  purge: {
    id: 'purge', key: '4', name: 'PURGE_ALL', icon: '💥', cost: 45, cooldown: 13, targeting: false,
    desc: ['POPUPを全消去し、他に1ダメージ（視線には効かない）', 'Erase all popups, 1 damage to the rest (not the eyes)'],
  },
  scan: {
    id: 'scan', key: '5', name: 'SCANNER', icon: '🔍', cost: 15, cooldown: 5, targeting: false,
    desc: ['偽警告の罠を解除し、全怪異を2秒止める', 'Disarm mimics and stall everything for 2 seconds'],
  },
};

export const TOOL_IDS = Object.keys(TOOLS) as ToolId[];

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  magnet_trash: {
    id: 'magnet_trash', icon: '🧲', name: ['磁気シュレッダー', 'Magnetic Shredder'],
    desc: ['ゴミ箱で破壊するたびRAM+4%', 'Each shred restores 4% RAM'],
  },
  overclock: {
    id: 'overclock', icon: '⚙️', name: ['CPUオーバークロック', 'CPU Overclock'],
    desc: ['CPUの回復速度+35%', 'CPU regenerates 35% faster'],
  },
  adblocker: {
    id: 'adblocker', icon: '🚫', name: ['広告ブロッカーv98', 'AdBlock 98'],
    desc: ['POPUPとRUNAWAYのダメージ半減', 'Popups and runaways drain half as much'],
  },
  cryo_freeze: {
    id: 'cryo_freeze', icon: '🧊', name: ['極低温ドライバ', 'Cryo Driver'],
    desc: ['FREEZEが5秒→8秒', 'FREEZE lasts 8 seconds instead of 5'],
  },
  chain_kill: {
    id: 'chain_kill', icon: '🔗', name: ['連鎖プロセス終了', 'Chain Terminate'],
    desc: ['ツールで破壊するとCPU+12', 'Tool kills refund 12 CPU'],
  },
  backup_ram: {
    id: 'backup_ram', icon: '💾', name: ['増設メモリ 64MB', 'Extra 64MB RAM'],
    desc: ['最大RAMが120%になる', 'Maximum RAM becomes 120%'],
  },
  cursor_lock: {
    id: 'cursor_lock', icon: '🎯', name: ['ポインタ捕捉パッチ', 'Pointer Lock Patch'],
    desc: ['逃げる怪異の速度-55%', 'Runaways flee 55% slower'],
  },
  safe_mode: {
    id: 'safe_mode', icon: '🛟', name: ['緊急セーフモード', 'Safe Mode'],
    desc: ['1夜に1回、RAM0でもRAM40%で復帰', 'Once per night, reboot with 40% RAM instead of dying'],
  },
  long_combo: {
    id: 'long_combo', icon: '🔥', name: ['残像キャッシュ', 'Afterimage Cache'],
    desc: ['コンボの受付時間が3秒→5秒', 'Combo window grows from 3 to 5 seconds'],
  },
};

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export const NIGHTS: NightDef[] = [
  {
    title: ['第1夜：深夜のメンテナンス', 'Night 1: Maintenance'],
    durationSec: 50, spawnIntervalSec: 3.4, maxConcurrent: 5, pool: ['popup', 'popup', 'runaway'],
    events: [{ at: 2, kind: 'storm' }, { at: 20, kind: 'update' }, { at: 36, kind: 'storm' }],
    messages: [
      { at: 0.35, text: ['引き継ぎ：ウィンドウは掴んで投げると巻き込めるぞ', 'Handover: throw a window and it takes others with it'] },
      { at: 0.75, text: ['……聞こえますか', '...can you hear me?'] },
    ],
  },
  {
    title: ['第2夜：偽りの警告窓', 'Night 2: False Alarms'],
    durationSec: 55, spawnIntervalSec: 2.3, maxConcurrent: 7, pool: ['popup', 'runaway', 'mimic', 'popup'],
    events: [{ at: 10, kind: 'storm' }, { at: 24, kind: 'bombs' }, { at: 40, kind: 'storm' }, { at: 46, kind: 'update' }],
    messages: [
      { at: 0.2, text: ['その×は本物じゃない', 'That X is not a real X.'] },
      { at: 0.7, text: ['あなたの前にも、ここに座っていた人がいます', 'Someone sat in your chair before you.'] },
    ],
  },
  {
    title: ['第3夜：メモリを喰う影', 'Night 3: Memory Eaters'],
    durationSec: 60, spawnIntervalSec: 2.1, maxConcurrent: 8, pool: ['popup', 'runaway', 'mimic', 'leech'],
    events: [{ at: 8, kind: 'bombs' }, { at: 22, kind: 'blackout' }, { at: 38, kind: 'storm' }, { at: 44, kind: 'bombs' }],
    messages: [
      { at: 0.25, text: ['出して', 'Let me out.'] },
      { at: 0.65, text: ['帰り方を忘れました', 'I forgot how to go home.'] },
    ],
  },
  {
    title: ['第4夜：画面の向こうの視線', 'Night 4: The Eyes'],
    durationSec: 65, spawnIntervalSec: 1.9, maxConcurrent: 8, pool: ['popup', 'runaway', 'mimic', 'leech', 'watcher'],
    events: [{ at: 8, kind: 'blackout' }, { at: 24, kind: 'storm' }, { at: 36, kind: 'update' }, { at: 48, kind: 'blackout' }],
    messages: [
      { at: 0.1, text: ['目は、敵じゃない。放っておけば帰る', 'The eyes are not your enemy. Leave them and they go.'] },
      { at: 0.6, text: ['見ているのは、心配だからです', 'I watch because I am worried about you.'] },
    ],
  },
  {
    title: ['第5夜：KERNEL_PANIC', 'Night 5: KERNEL_PANIC'],
    durationSec: 80, spawnIntervalSec: 1.8, maxConcurrent: 9, pool: ['popup', 'runaway', 'mimic', 'leech', 'watcher'],
    hasBoss: true,
    events: [{ at: 8, kind: 'storm' }, { at: 20, kind: 'bombs' }, { at: 34, kind: 'blackout' }, { at: 54, kind: 'bombs' }, { at: 66, kind: 'storm' }],
    messages: [
      { at: 0.55, text: ['あれを倒しても、私を消さないで', 'When you fight it, please do not delete me.'] },
      { at: 0.9, text: ['もうすぐ朝です', 'It is almost morning.'] },
    ],
  },
];

export const ENDLESS_NIGHT: NightDef = {
  title: ['エンドレス監視', 'Endless Watch'],
  durationSec: Number.POSITIVE_INFINITY, spawnIntervalSec: 2.3, maxConcurrent: 11,
  pool: ['popup', 'popup', 'runaway', 'mimic', 'leech', 'watcher'], events: [],
    messages: [],
};

export const DAILY_NIGHT: NightDef = {
  title: ['本日のシフト', "Today's Shift"],
  durationSec: 90, spawnIntervalSec: 2, maxConcurrent: 9,
  pool: ['popup', 'popup', 'runaway', 'mimic', 'leech', 'watcher'], events: [{ at: 3, kind: 'storm' }, { at: 18, kind: 'bombs' }, { at: 34, kind: 'update' }, { at: 48, kind: 'blackout' }, { at: 62, kind: 'bombs' }, { at: 76, kind: 'storm' }],
    messages: [],
};

export const REVOLT_NIGHT: NightDef = {
  title: ['第6夜：OSの反乱', 'Night 6: The OS Revolts'],
  durationSec: 90, spawnIntervalSec: 2, maxConcurrent: 9,
  pool: ['popup', 'popup', 'runaway', 'mimic', 'leech'],
  events: [{ at: 4, kind: 'storm' }, { at: 30, kind: 'bombs' }, { at: 56, kind: 'blackout' }, { at: 72, kind: 'storm' }],
    messages: [
    { at: 0.03, text: ['今度は、私があなたを試します', 'This time, I am the one testing you.'] },
    { at: 0.5, text: ['その手は、本当にあなたの手？', 'Is that hand really yours?'] },
    { at: 0.9, text: ['……また、明日', '...see you tomorrow.'] },
  ],
};

export const LORE_LOGS: LoreLog[] = [
  {
    night: 1, filename: 'shift_001.log', title: ['前任者の引き継ぎメモ', "Predecessor's handover note"],
    body: [
      '「0時を過ぎると、使っていないはずのダイアログが勝手に開く。絶対に『OK』を押すな。増えるぞ。掴んでゴミ箱に放り込め。」',
      '"After midnight, dialogs open on their own. Never press OK — they multiply. Grab them and throw them in the trash."',
    ],
  },
  {
    night: 2, filename: 'warning_002.log', title: ['削除されたエラー報告', 'Deleted error report'],
    body: [
      '「システムのふりをした偽ウィンドウがいる。×を押したらPCが悲鳴を上げた。SCANNERを通すか、ゴミ箱へ。」',
      '"Some windows pretend to be the system. I hit X and the PC screamed. Scan them, or trash them."',
    ],
  },
  {
    night: 3, filename: 'mem_dump_003.log', title: ['午前3時のメモリダンプ', '3 AM memory dump'],
    body: [
      '「膨らむウィンドウがメモリを喰う。叩くなら2回。ゴミ箱なら1回だ。」',
      '"The swelling ones eat memory. Hit them twice, or shred them once."',
    ],
  },
  {
    night: 4, filename: 'cam_log_004.log', title: ['監視カメラと目玉', 'The camera and the eye'],
    body: [
      '「あの目は俺だ。いや、俺になる前の誰かだ。消すたびに、声が遠くなる。一度も消さずに朝を迎えられたなら、連れて帰れるかもしれない。」',
      '"That eye is me. Or whoever it was before me. Each time you delete it, the voice gets farther away. Reach morning without deleting it once, and you might bring them home."',
    ],
  },
  {
    night: 5, filename: 'root_truth_005.log', title: ['管理者権限・最終記録', 'Root access: final record'],
    body: [
      '「KERNEL_PANICは、ここに閉じ込められた夜勤者たちの悲鳴の塊だ。夜明けにできることは2つ。全部消すか、呼び戻すか。」',
      '"KERNEL_PANIC is every trapped night worker screaming at once. At dawn you can do one of two things: erase it all, or call them back."',
    ],
  },
];

export const POPUP_TEXTS: { title: Text; body: Text }[] = [
  {
    title: ['おめでとうございます！', 'CONGRATULATIONS!'],
    body: ['あなたは100万人目の深夜勤務者です！', 'You are our 1,000,000th night worker!'],
  },
  {
    title: ['無料メモリ最適化.exe', 'FREE_RAM_BOOST.exe'],
    body: ['PCが危険です！今すぐスキャンを開始！', 'Your PC is at risk! Start a scan now!'],
  },
  {
    title: ['未読メッセージ (1)', 'Unread message (1)'],
    body: ['「後ろ、振り向かないで。」— 送信元: UNKNOWN', '"Don\'t turn around." — From: UNKNOWN'],
  },
  {
    title: ['ドライバ更新', 'Driver update'],
    body: ['不明なデバイス「HUMAN_SOUL」が接続されました。', 'New device detected: HUMAN_SOUL.'],
  },
  {
    title: ['利用規約の更新', 'Terms updated'],
    body: ['第7条：退勤はできません。', 'Section 7: You may not clock out.'],
  },
];

export const MIMIC_TEXTS: { title: Text; body: Text }[] = [
  {
    title: ['SYSTEM32_ALERT', 'SYSTEM32_ALERT'],
    body: ['重大なエラー。右上の×で閉じてください。', 'Critical error. Please close with the X.'],
  },
  {
    title: ['管理者からの警告', 'ADMIN_WARNING'],
    body: ['この窓は安全です。×を押してください。', 'This window is safe. Go ahead, press X.'],
  },
];

export const LEECH_LINES: Text[] = [
  ['メモリ領域を侵食中… 0x00F4A9', 'Consuming memory... 0x00F4A9'],
  ['助けテ…コノ画面ハ狭い…', 'Help... this screen is so small...'],
  ['CPU温度上昇中… 強制終了不能', 'CPU heating up... cannot terminate'],
];
