// 状態を受け取って HTML を返すだけ。操作は main.ts が受け付ける。
import { isMuted } from '../audio';
import { VERDICT_TEXT, describeStep, verify } from './daily/help';
import type { Step } from './daily/modules';
import type { Design } from './maker/code';
import { documents, type Timers } from './live/behaviors';
import { CHAT_MAX, ROLE_NAMES, formatTime, type MatchKind, type Role } from './online/match';
import { startupPath } from './console/run';
import { WIDE, defaultPoint, type Point } from './ui/desktop';
import { btn, esc } from './ui/html';
import { nameOf } from './rules';
import { ALL_STAGES, GLOSSARY, STAGES } from './stages';
import type { Stage, State, VFile } from './types';

export type Tab = 'procs' | 'files' | 'startups' | 'net' | 'log' | 'cmd' | 'words';
export type Overlay = 'greeting' | 'destroyed' | 'cleared' | null;

export type Mode = 'easy' | 'hard' | 'daily';
export type Reached = Record<'easy' | 'hard', number>;

/** 毎日版（と練習問題）の付帯情報。章を遊んでいる時は null */
export interface DailyInfo {
  practice: boolean;
  number: number;
  par: number;
  streak: number;
  fails: number;
  /** 本日の問題をすでにクリアしたか */
  cleared: boolean;
  /** 共有ボタンの結果 */
  shared: string;
  solution: Step[];
  /** 解き方を見たか */
  peeked: boolean;
}

/** 協力・対戦の間の情報 */
export interface OnlineInfo {
  kind: MatchKind;
  host: boolean;
  /** 協力での担当。対戦では null */
  role: Role | null;
  chat: { mine: boolean; text: string }[];
  startedAt: number;
  myMs: number | null;
  /** 切断など、続けられない理由 */
  error: string;
}

/** 自作の問題を遊んでいる間の情報 */
export interface MakerInfo {
  /** 以前の「仕掛けを選ぶ」形式の設計。自作の問題では null */
  design: Design | null;
  code: string;
  /** 作者が公開前に解いている */
  testing: boolean;
  shared: string;
}
export const modeOf = (index: number): Mode => (index < 0 ? 'daily' : index < STAGES.length ? 'easy' : 'hard');
export const firstOf = (mode: 'easy' | 'hard'): number => (mode === 'easy' ? 0 : STAGES.length);

export interface View {
  stage: Stage;
  daily: DailyInfo | null;
  online: OnlineInfo | null;
  maker: MakerInfo | null;
  /** デスクトップで開いているウィンドウ（後ろほど手前） */
  windows: string[];
  positions: Record<string, Point>;
  /** コマンドプロンプトの表示内容 */
  console: string[];
  /** 勝手に動くウイルスの経過時間 */
  timers: Timers;
  elapsed: number;
  /** 一覧と照合したファイル */
  checked: Set<string>;
  /** 章は -1 以外。毎日版は -1 */
  index: number;
  /** 各モードで到達した章（モード内の番号） */
  reached: Reached;
  state: State;
  tab: Tab;
  selected: string | null;
  showHidden: boolean;
  hintsShown: number;
  marks: Set<string>;
  message: string;
  voice: string;
  overlay: Overlay;
}

const TABS: [Tab, string][] = [['procs', 'タスクマネージャー'], ['files', 'ファイル'], ['startups', '自動起動'], ['net', '通信モニタ'], ['log', 'イベントログ'], ['cmd', '>_ コマンドプロンプト'], ['words', '❓ 用語']];

const fileById = (v: View, id: string) => v.stage.files.find((f) => f.id === id) as VFile;
const exists = (v: View, id: string) => !v.state.deleted.includes(id);
const label = (v: View, f: VFile) => esc(nameOf(f, v.state.turns));
const flag = (v: View, id: string) => (v.marks.has(id) ? '<span class="flag">⚑</span>' : '');

const canOperate = (v: View) => v.online?.role !== 'analyst';
const canInspect = (v: View) => v.online?.role !== 'operator';
const icon = (name: string) => (name.endsWith('.exe') ? '⚙️' : name.endsWith('.dll') ? '🧩' : name.endsWith('.bat') ? '📜' : name.endsWith('.txt') ? '📄' : '📦');
/** 見えるファイル。操作担当には正規ファイル一覧を渡さない */
const readable = (v: View, id: string) => canInspect(v) || id !== 'list';

function properties(v: View, f: VFile): string {
  const locked = f.lock && !v.state.unlocked.includes(f.id);
  const generated = modeOf(v.index) === 'daily';
  const secret = '<span class="secret">調査担当に聞いてください</span>';
  const hash = v.state.repaired.includes(f.id) ? '修復済み（予備と一致）' : f.hash;
  const check = generated && canInspect(v) && f.kind !== 'data'
    ? (v.checked.has(f.id) && !v.state.repaired.includes(f.id)
      ? `<p class="verdict">${VERDICT_TEXT[verify(v.stage, f.id)]}</p>` : `<div class="row">${btn('check', f.id, '📋 正規ファイル一覧と照合')}</div>`) : '';
  const ops = [
    btn('mark', f.id, v.marks.has(f.id) ? '⚑ 印を外す' : '⚑ 怪しい印'),
    canOperate(v) && modeOf(v.index) !== 'easy' ? btn('repair', f.id, '🔧 予備から修復') : '',
    canOperate(v) ? btn('delete', f.id, '削除する', 'class="danger"') : '',
  ];
  return `<div class="props"><h3>${icon(f.name)} ${label(v, f)}</h3><dl>
    <dt>場所</dt><dd>${esc(f.folder)}</dd><dt>署名</dt><dd>${canInspect(v) ? esc(f.signer) : secret}</dd>
    <dt>作成日時</dt><dd>${f.created}</dd><dt>サイズ</dt><dd>${f.size}</dd><dt>ハッシュ</dt><dd>${canInspect(v) ? hash : secret}</dd></dl>
    ${check}
    ${f.content ? `<pre>${esc(f.content)}</pre>` : ''}
    ${locked && canOperate(v) ? `<form data-unlock="${f.id}" class="row"><input name="code" inputmode="numeric" maxlength="4" placeholder="4桁の番号" aria-label="暗証番号" autocomplete="off"><button>保護を外す</button></form>` : ''}
    <div class="row">${ops.join('')}</div></div>`;
}

function procsHtml(v: View): string {
  const rows = v.stage.procs.filter((p) => !p.cloaked && v.state.procs[p.id] !== 'stopped').map((p) => {
    const f = fileById(v, p.fileId);
    const asleep = v.state.procs[p.id] === 'suspended';
    // 数値の大半は見た目だけ。採掘は CPU、身代金はディスクを使い切るので手がかりになる
    const running = !asleep;
    const cpu = !running ? 0 : p.behavior === 'miner' ? 88 + (p.pid % 11) : ((p.pid * 7 + v.state.turns * 13) % 90) / 10;
    const disk = !running ? 0 : p.behavior === 'ransom' ? 96 + (p.pid % 4) : (p.pid * 3) % 5;
    const hot = (n: number) => (n > 80 ? ' class="hot"' : '');
    const ops = canOperate(v)
      ? btn(asleep ? 'resume' : 'suspend', p.id, asleep ? '再開' : '一時停止') + btn('kill', p.id, '終了', 'class="danger"') : '';
    return `<li class="${asleep ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<span>${icon(f.name)}</span><b>${label(v, f)}</b><small>PID ${p.pid}・${f.kind === 'system' && f.id !== 'explorer' ? 'SYSTEM' : 'night'}${asleep ? '・一時停止中' : ''}</small></div>
      <div class="usage"><span${hot(cpu)}>CPU ${cpu.toFixed(0)}%</span><span${hot(disk)}>ディスク ${disk}%</span><span>${20 + (p.pid % 180)} MB</span></div>
      <div class="row">${btn('open', f.id, '調べる')}${ops}</div></li>`;
  });
  return `<ul class="list procs">${rows.join('')}</ul>`;
}

function filesHtml(v: View): string {
  const visible = v.stage.files.filter((f) => exists(v, f.id) && readable(v, f.id) && (v.showHidden || !f.hidden));
  const locked = new Set(documents(v.stage).slice(0, v.state.encrypted).map((f) => f.id));
  const folders = Array.from(new Set(visible.map((f) => f.folder))).sort();
  return `<label class="check"><input type="checkbox" name="hidden" data-act="hidden" ${v.showHidden ? 'checked' : ''}> 隠しファイルを表示</label>
    ${folders.map((folder) => `<h4>📁 ${esc(folder)}</h4><ul class="list">${visible.filter((f) => f.folder === folder).map((f) =>
      `<li class="${f.hidden ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<span>${locked.has(f.id) ? '🔒' : icon(f.name)}</span><b>${label(v, f)}${locked.has(f.id) ? '.locked' : ''}</b><small>${f.created}</small></div>${btn('open', f.id, '開く')}</li>`,
    ).join('')}</ul>`).join('')}`;
}

function startupsHtml(v: View): string {
  return `<ul class="list">${v.stage.startups.map((s) => {
    const off = v.state.disabled.includes(s.id);
    const f = fileById(v, s.fileId);
    return `<li class="${off ? 'asleep' : ''}"><div class="name"><b>${esc(s.name)}</b><small>${s.source} → ${label(v, f)}${exists(v, f.id) ? '' : '（削除済み）'}</small><small class="regpath">${esc(startupPath(s))}</small></div>
      <div class="row">${exists(v, f.id) ? btn('open', f.id, '調べる') : ''}${canOperate(v) ? btn('startup', s.id, off ? '有効にする' : '無効にする') : ''}${off ? '<small>無効</small>' : ''}</div></li>`;
  }).join('')}</ul>`;
}

function netHtml(v: View): string {
  const rows = (v.stage.connections ?? [])
    .filter((c) => v.state.online && v.stage.procs.some((p) => p.pid === c.pid && v.state.procs[p.id] !== 'stopped'))
    .map((c) => `<li><div class="name"><b>PID ${c.pid}</b><small>→ ${esc(c.dest)}</small></div></li>`);
  if (v.state.online) {
    v.stage.procs.filter((p) => p.behavior === 'spy' && v.state.procs[p.id] === 'running')
      .forEach((p) => rows.push(`<li><div class="name"><b>PID ${p.pid}</b><small>→ 198.51.100.7（送信 ${120 + v.elapsed * 37} KB・増加中）</small></div></li>`));
  }
  return `${v.state.online ? `<ul class="list">${rows.join('')}</ul>` : '<p>ネットワークを切断中のため、通信はありません。</p>'}
    ${canOperate(v) ? `<form data-pidop class="row pidop"><label>PIDを指定 <input name="pid" inputmode="numeric" maxlength="5" autocomplete="off"></label>
      <button name="op" value="suspend">一時停止</button><button name="op" value="resume">再開</button><button name="op" value="kill" class="danger">終了</button></form>` : ''}`;
}

function bodyHtml(v: View, tab: Tab): string {
  if (tab === 'net') return netHtml(v);
  if (tab === 'cmd') {
    return `<div class="cmd"><pre data-console>${esc(['Microsoft Windows [Version 10.0.22631]', 'help と入力すると、使えるコマンドが出ます。', '', ...v.console].join('\n'))}</pre>
      <form data-cmd><span>C:\\Users\\night&gt;</span><input name="cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="コマンド" maxlength="200"></form></div>`;
  }
  if (tab === 'procs') return procsHtml(v);
  if (tab === 'files') return filesHtml(v);
  if (tab === 'startups') return startupsHtml(v);
  if (tab === 'words') return `<dl class="words">${GLOSSARY.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl>`;
  return `<ol class="log">${v.state.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`;
}

function overlayHtml(v: View): string {
  const stage = v.stage;
  if (!v.overlay) return '';
  if (v.overlay === 'greeting') {
    return `<div class="overlay"><div class="dialog terminal" role="dialog"><h2>${esc(stage.title)}</h2>
      ${v.online?.role ? `<p>あなたは <b>${ROLE_NAMES[v.online.role]}</b> です。${v.online.role === 'analyst' ? 'ハッシュと正規ファイル一覧が見えます。操作は相手に頼んでください。' : '端末を操作できます。何が偽物かは相手に聞いてください。'}</p>` : ''}
      <p class="speech">&gt; ${esc(stage.greeting)}</p>${btn('begin', '', '調べ始める', 'class="primary"')}</div></div>`;
  }
  if (v.overlay === 'destroyed') {
    if (v.state.encrypted > 0 && v.message.includes('暗号化')) {
      return `<div class="overlay"><div class="dialog ransom" role="dialog"><h2>🔒 YOUR FILES ARE ENCRYPTED</h2><p>${esc(v.message)}</p>
        <p class="ransom-clock">71:59:42</p><p><small>（ゲーム内の演出です。支払い先はありません）</small></p>${btn('restart', '', '最初からやり直す', 'class="primary"')}</div></div>`;
    }
    return `<div class="overlay"><div class="dialog bsod" role="dialog"><h2>:( システム破損</h2><p>${esc(v.message)}</p><p><small>停止コード: CRITICAL_PROCESS_DIED</small></p>
      ${v.online?.role === 'analyst' ? '<p>操作担当がやり直すのを待っています…</p>' : btn('restart', '', v.daily || v.online ? '最初からやり直す' : 'この章をやり直す', 'class="primary"')}</div></div>`;
  }
  const explain = `<div class="explain"><h3>何が起きていたのか</h3><ul>${stage.explain.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`;
  return `<div class="overlay"><div class="dialog" role="dialog">${v.online ? onlineClear(v, v.online, explain) : v.maker ? makerClear(v, v.maker, explain) : v.daily ? dailyClear(v, v.daily, explain) : chapterClear(v, explain)}</div></div>`;
}

function onlineClear(v: View, o: OnlineInfo, explain: string): string {
  const again = o.host
    ? btn('again', '', '担当を交代してもう1問', 'class="primary"')
    : '<p>部屋を作った人が次の問題を始めるのを待っています…</p>';
  return `<h2>二人で駆除完了</h2><p class="score">手数 <b>${v.state.turns}</b> ／ 時間 <b>${formatTime(o.myMs ?? 0)}</b></p>${explain}
    <div class="row center">${again}${btn('close', '', '閉じる')}${btn('home', '', 'ホームへ')}</div>`;
}

function makerClear(v: View, maker: MakerInfo, explain: string): string {
  const head = maker.testing ? 'テストプレイ成功！公開できます' : '投稿された感染を駆除しました';
  return `<h2>${head}</h2><p class="score">手数 <b>${v.state.turns}</b> ／ ヒント ${v.hintsShown}回</p>${explain}
    <div class="row center">${btn('copy-work', maker.code, maker.testing ? 'この問題のURLをコピー' : 'URLをコピーして友だちに渡す', 'class="primary"')}${btn('maker', '', '🛠 工房へ')}${btn('home', '', 'ホームへ')}</div>
    <p role="status">${esc(maker.shared)}</p>`;
}

function chapterClear(v: View, explain: string): string {
  const mode = modeOf(v.index);
  const last = v.index === ALL_STAGES.length - 1 || v.index === STAGES.length - 1;
  return `<h2>${last ? '全章クリア' : '駆除完了'}</h2><p>${esc(v.stage.clear)}</p>${explain}
    <p>再起動 ${v.state.reboots}回 ／ ヒント ${v.hintsShown}回</p>
    ${!last ? btn('jump', String(v.index + 1), '次の章へ ▶', 'class="primary"')
      : mode === 'easy' ? btn('jump', String(firstOf('hard')), '🔥 むずかしいモードへ ▶', 'class="primary"')
        : btn('daily', '', '📅 本日の感染へ ▶', 'class="primary"')}${btn('home', '', 'ホームへ')}`;
}

function dailyClear(v: View, daily: DailyInfo, explain: string): string {
  return `<h2>${daily.practice ? '練習問題クリア' : `本日の感染 #${daily.number} 駆除完了`}</h2><p>${esc(v.stage.clear)}</p>
    <p class="score">手数 <b>${v.state.turns}</b>（目安 ${daily.par}）<br>再起動 ${v.state.reboots}回 ／ ヒント ${v.hintsShown}回 ／ 失敗 ${daily.fails}回
    ${daily.practice ? '' : `<br>🔥 連続 <b>${daily.streak}</b>日`}${daily.peeked ? '<br>（解き方を見ました）' : ''}</p>${explain}
    <div class="row center">${daily.practice ? '' : btn('share', '', '結果を共有', 'class="primary"')}${btn('practice', '', '練習問題をもう1問', daily.practice ? 'class="primary"' : '')}${btn('close', '', '閉じる')}${btn('home', '', 'ホームへ')}</div>
    <p role="status">${esc(daily.shared)}</p>`;
}

/** 章の選択。毎日版と対戦では、その情報になる */
function chapterPicker(v: View): string {
  if (v.maker) return `<span class="daily-head">${v.maker.testing ? '🛠 テストプレイ' : '📨 投稿された感染'}</span>`;
  if (v.online) return `<span class="daily-head">${v.online.kind === 'coop' ? `🤝 協力｜${ROLE_NAMES[v.online.role as Role]}` : '⚔️ 対戦'}</span>`;
  if (v.daily) {
    return `<div class="row"><span class="daily-head">${v.daily.practice ? '練習問題' : `#${v.daily.number} ／ 🔥 連続 ${v.daily.streak}日${v.daily.cleared ? ' ／ ✅ クリア済み' : ''}`}</span>
      ${v.daily.practice ? btn('daily', '', '本日の問題へ') : ''}${btn('practice', '', '🎲 別の練習問題')}</div>`;
  }
  const mode = modeOf(v.index) as 'easy' | 'hard';
  const options = ALL_STAGES.map((s, i) => {
    if (modeOf(i) !== mode) return '';
    const local = i - firstOf(mode);
    const locked = local > v.reached[mode];
    return `<option value="${i}" ${i === v.index ? 'selected' : ''} ${locked ? 'disabled' : ''}>${locked ? `第${local + 1}章：？？？` : s.title}</option>`;
  }).join('');
  return `<select name="chapter" data-chapter aria-label="章を選ぶ">${options}</select>`;
}

/** 対戦の進み具合と、協力のチャット */
function onlineHtml(v: View): string {
  const o = v.online;
  if (!o) return '';
  if (o.kind === 'versus') return o.error ? `<p class="error" role="alert">${esc(o.error)}</p>` : '';
  const error = o.error ? `<p class="error" role="alert">${esc(o.error)}</p>` : '';
  const lines = o.chat.slice(-5).map((c) => `<li><b>${c.mine ? 'あなた' : '相手'}</b> ${esc(c.text)}</li>`).join('');
  return `<div class="online"><ul class="chat" aria-live="polite">${lines || '<li class="empty">相手への伝言をここで送れます。例：「syncd.exe は偽物」</li>'}</ul>
    <form data-chat class="row"><input name="chat" maxlength="${CHAT_MAX}" placeholder="メッセージ" aria-label="メッセージ" autocomplete="off"><button>送る</button></form>${error}</div>`;
}

/** 本日の感染のヒントを使い切ったら、解き方を見られる */
function solutionHtml(v: View): string {
  const daily = v.daily;
  if (!daily || v.hintsShown < v.stage.hints.length) return '';
  if (!daily.peeked) return `<div class="row">${btn('peek', '', '📖 どうしても無理：解き方を見る')}</div>`;
  return `<div class="hint"><b>解き方の一例</b>（途中から操作していた場合は「最初からやり直す」を押してから）<ol>${daily.solution.map((step) => `<li>${esc(describeStep(v.stage, step))}</li>`).join('')}<li>再起動して確認する</li></ol></div>`;
}

const WINDOW_TITLES: Record<Tab, string> = {
  procs: 'タスク マネージャー', files: 'エクスプローラー', startups: 'スタートアップの管理',
  net: 'リソース モニター', log: 'イベント ビューアー', cmd: 'コマンド プロンプト', words: 'ヘルプ',
};
const windowHtml = (tag: string, title: string, body: string) =>
  `<${tag} class="window"><div class="titlebar"><span>${title}</span><span aria-hidden="true">— ▢ ✕</span></div><div class="window-body">${body}</div></${tag}>`;

const ICONS: Record<Tab, string> = { procs: '📊', files: '📁', startups: '🚀', net: '🌐', log: '📋', cmd: '⬛', words: '❓' };
const EMPTY_PROPS = '<p class="empty">「調べる」か「開く」で、ファイルの詳細がここに出ます。</p>';

/** 狭い画面はタブ、広い画面はアイコンとウィンドウ */
function workspaceHtml(v: View, tabs: [Tab, string][], open: VFile | null): string {
  const props = open ? properties(v, open) : EMPTY_PROPS;
  if (!window.matchMedia(WIDE).matches) {
    return `<nav>${tabs.map(([id, label]) => btn('tab', id, label, id === v.tab ? 'class="on"' : '')).join('')}</nav>
      <main>${windowHtml('section', WINDOW_TITLES[v.tab], bodyHtml(v, v.tab))}${windowHtml('aside', 'プロパティ', props)}</main>`;
  }
  const icons = tabs.map(([id, label]) => btn('tab', id, `<span>${ICONS[id]}</span>${label.replace(/^(>_|❓) /, '')}`, 'class="desk-icon"')).join('');
  const windows = v.windows.map((key, z) => {
    const isProps = key === 'props';
    if (isProps && !open) return '';
    const at = v.positions[key] ?? (isProps ? { x: 600, y: 30 } : defaultPoint(Object.keys(WINDOW_TITLES).indexOf(key)));
    return `<div class="window ${isProps ? 'props-window' : ''}" data-win="${key}" style="left:${at.x}px;top:${at.y}px;z-index:${z + 1}">
      <div class="titlebar"><span>${isProps ? 'プロパティ' : WINDOW_TITLES[key as Tab]}</span>${btn('close-win', key, '✕', 'aria-label="閉じる"')}</div>
      <div class="window-body" data-scroll="${key}">${isProps ? props : bodyHtml(v, key as Tab)}</div></div>`;
  }).join('');
  return `<div class="desktop"><div class="desk-icons">${icons}</div>${windows}</div>`;
}

/** ゲーム内の時刻。操作するたびに夜が更ける */
export const clockText = (turns: number): string => {
  const minutes = 2 * 60 + 47 + turns;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
};

export function pageHtml(v: View): string {
  const stage = v.stage;
  const open = v.selected && exists(v, v.selected) && readable(v, v.selected) ? fileById(v, v.selected) : null;
  const tabs = TABS.filter(([id]) => id !== 'net' || stage.connections || stage.procs.some((p) => p.behavior === 'spy'));
  const network = canOperate(v)
    ? btn('network', '', v.state.online ? '🌐 接続中（切る）' : '⛔ 切断中（つなぐ）', v.state.online ? '' : 'class="off"')
    : `<span class="tray-text">${v.state.online ? '🌐 接続中' : '⛔ 切断中'}</span>`;
  const retry = v.daily || v.online ? '最初からやり直す' : 'この章をやり直す';
  const buttons = [
    v.online ? '' : btn('hint', '', `💡 ヒント (${v.hintsShown}/${stage.hints.length})`, v.hintsShown >= stage.hints.length ? 'disabled' : ''),
    canOperate(v) ? btn('restart', '', retry) + btn('reboot', '', '🔄 再起動して確認', 'class="primary"') : '',
  ];
  return `
    <header><div class="topbar">${chapterPicker(v)}</div>
      <h1>${esc(stage.title)}</h1><p>${esc(stage.brief)}</p>
      ${stage.limit === undefined ? '' : `<p class="limit">⏳ 残り操作 ${Math.max(0, stage.limit - v.state.turns)} 回</p>`}</header>
    ${onlineHtml(v)}
    ${v.voice ? `<p class="voice" role="status">&gt; ${esc(v.voice)}</p>` : ''}
    ${workspaceHtml(v, tabs, open)}
    <footer>
      <p class="message" role="status">${esc(v.message)}</p>
      <div class="row">${buttons.join('')}</div>
      ${stage.hints.slice(0, v.hintsShown).map((h) => `<p class="hint">💡 ${esc(h)}</p>`).join('')}
      ${solutionHtml(v)}
    </footer>
    <div class="taskbar">${btn('home', '', '🏠 ホーム', 'class="start"')}<span class="spacer"></span>${network}
      ${btn('mute', '', isMuted() ? '🔇' : '🔊', 'aria-label="音の切り替え"')}<span class="tray-text clock">${clockText(v.state.turns)}<br>12/27</span></div>
    ${overlayHtml(v)}`;
}
