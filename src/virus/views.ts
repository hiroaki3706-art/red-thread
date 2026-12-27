// 状態を受け取って HTML を返すだけ。操作は main.ts が受け付ける。
import { isMuted } from '../audio';
import { nameOf } from './rules';
import { ALL_STAGES, GLOSSARY, STAGES } from './stages';
import type { Stage, State, VFile } from './types';

export type Tab = 'procs' | 'files' | 'startups' | 'net' | 'log' | 'words';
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
}
export const modeOf = (index: number): Mode => (index < 0 ? 'daily' : index < STAGES.length ? 'easy' : 'hard');
export const firstOf = (mode: 'easy' | 'hard'): number => (mode === 'easy' ? 0 : STAGES.length);

export interface View {
  stage: Stage;
  daily: DailyInfo | null;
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

const TABS: [Tab, string][] = [['procs', 'タスクマネージャー'], ['files', 'ファイル'], ['startups', '自動起動'], ['net', '通信モニタ'], ['log', 'イベントログ'], ['words', '❓ 用語']];

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const btn = (act: string, id: string, label: string, extra = '') =>
  `<button data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
const fileById = (v: View, id: string) => v.stage.files.find((f) => f.id === id) as VFile;
const exists = (v: View, id: string) => !v.state.deleted.includes(id);
const label = (v: View, f: VFile) => esc(nameOf(f, v.state.turns));
const flag = (v: View, id: string) => (v.marks.has(id) ? '<span class="flag">⚑</span>' : '');

function properties(v: View, f: VFile): string {
  const locked = f.lock && !v.state.unlocked.includes(f.id);
  return `<div class="props"><h3>${label(v, f)}</h3><dl>
    <dt>場所</dt><dd>${esc(f.folder)}</dd><dt>署名</dt><dd>${esc(f.signer)}</dd>
    <dt>作成日時</dt><dd>${f.created}</dd><dt>サイズ</dt><dd>${f.size}</dd><dt>ハッシュ</dt><dd>${v.state.repaired.includes(f.id) ? '修復済み（予備と一致）' : f.hash}</dd></dl>
    ${f.content ? `<pre>${esc(f.content)}</pre>` : ''}
    ${locked ? `<form data-unlock="${f.id}" class="row"><input name="code" inputmode="numeric" maxlength="4" placeholder="4桁の番号" aria-label="暗証番号" autocomplete="off"><button>保護を外す</button></form>` : ''}
    <div class="row">${btn('mark', f.id, v.marks.has(f.id) ? '⚑ 印を外す' : '⚑ 怪しい印')}${modeOf(v.index) !== 'easy' ? btn('repair', f.id, '🔧 予備から修復') : ''}${btn('delete', f.id, '削除する', 'class="danger"')}</div></div>`;
}

function procsHtml(v: View): string {
  const rows = v.stage.procs.filter((p) => !p.cloaked && v.state.procs[p.id] !== 'stopped').map((p) => {
    const f = fileById(v, p.fileId);
    const asleep = v.state.procs[p.id] === 'suspended';
    return `<li class="${asleep ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<b>${label(v, f)}</b><small>PID ${p.pid}${asleep ? '・一時停止中' : ''}</small></div>
      <div class="row">${btn('open', f.id, '調べる')}${btn(asleep ? 'resume' : 'suspend', p.id, asleep ? '再開' : '一時停止')}${btn('kill', p.id, '終了', 'class="danger"')}</div></li>`;
  });
  return `<ul class="list">${rows.join('')}</ul>`;
}

function filesHtml(v: View): string {
  const visible = v.stage.files.filter((f) => exists(v, f.id) && (v.showHidden || !f.hidden));
  const folders = Array.from(new Set(visible.map((f) => f.folder))).sort();
  return `<label class="check"><input type="checkbox" name="hidden" data-act="hidden" ${v.showHidden ? 'checked' : ''}> 隠しファイルを表示</label>
    ${folders.map((folder) => `<h4>📁 ${esc(folder)}</h4><ul class="list">${visible.filter((f) => f.folder === folder).map((f) =>
      `<li class="${f.hidden ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<b>${label(v, f)}</b><small>${f.created}</small></div>${btn('open', f.id, '開く')}</li>`,
    ).join('')}</ul>`).join('')}`;
}

function startupsHtml(v: View): string {
  return `<ul class="list">${v.stage.startups.map((s) => {
    const off = v.state.disabled.includes(s.id);
    const f = fileById(v, s.fileId);
    return `<li class="${off ? 'asleep' : ''}"><div class="name"><b>${esc(s.name)}</b><small>${s.source} → ${label(v, f)}${exists(v, f.id) ? '' : '（削除済み）'}</small></div>
      <div class="row">${exists(v, f.id) ? btn('open', f.id, '調べる') : ''}${btn('startup', s.id, off ? '有効にする' : '無効にする')}</div></li>`;
  }).join('')}</ul>`;
}

function netHtml(v: View): string {
  const rows = (v.stage.connections ?? [])
    .filter((c) => v.state.online && v.stage.procs.some((p) => p.pid === c.pid && v.state.procs[p.id] !== 'stopped'))
    .map((c) => `<li><div class="name"><b>PID ${c.pid}</b><small>→ ${esc(c.dest)}</small></div></li>`);
  return `${v.state.online ? `<ul class="list">${rows.join('')}</ul>` : '<p>ネットワークを切断中のため、通信はありません。</p>'}
    <form data-pidop class="row pidop"><label>PIDを指定 <input name="pid" inputmode="numeric" maxlength="5" autocomplete="off"></label>
      <button name="op" value="suspend">一時停止</button><button name="op" value="resume">再開</button><button name="op" value="kill" class="danger">終了</button></form>`;
}

function bodyHtml(v: View): string {
  if (v.tab === 'net') return netHtml(v);
  if (v.tab === 'procs') return procsHtml(v);
  if (v.tab === 'files') return filesHtml(v);
  if (v.tab === 'startups') return startupsHtml(v);
  if (v.tab === 'words') return `<dl class="words">${GLOSSARY.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl>`;
  return `<ol class="log">${v.state.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`;
}

function overlayHtml(v: View): string {
  const stage = v.stage;
  if (!v.overlay) return '';
  if (v.overlay === 'greeting') {
    return `<div class="overlay"><div class="dialog terminal" role="dialog"><h2>${stage.title}</h2>
      <p class="speech">&gt; ${esc(stage.greeting)}</p>${btn('begin', '', '調べ始める', 'class="primary"')}</div></div>`;
  }
  if (v.overlay === 'destroyed') {
    return `<div class="overlay"><div class="dialog bsod" role="dialog"><h2>システム破損</h2><p>${esc(v.message)}</p>
      ${btn('restart', '', v.daily ? '最初からやり直す' : 'この章をやり直す', 'class="primary"')}</div></div>`;
  }
  const explain = `<div class="explain"><h3>何が起きていたのか</h3><ul>${stage.explain.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`;
  return `<div class="overlay"><div class="dialog" role="dialog">${v.daily ? dailyClear(v, v.daily, explain) : chapterClear(v, explain)}</div></div>`;
}

function chapterClear(v: View, explain: string): string {
  const mode = modeOf(v.index);
  const last = v.index === ALL_STAGES.length - 1 || v.index === STAGES.length - 1;
  return `<h2>${last ? '全章クリア' : '駆除完了'}</h2><p>${esc(v.stage.clear)}</p>${explain}
    <p>再起動 ${v.state.reboots}回 ／ ヒント ${v.hintsShown}回</p>
    ${!last ? btn('jump', String(v.index + 1), '次の章へ ▶', 'class="primary"')
      : mode === 'easy' ? btn('jump', String(firstOf('hard')), '🔥 むずかしいモードへ ▶', 'class="primary"')
        : btn('daily', '', '📅 本日の感染へ ▶', 'class="primary"')}`;
}

function dailyClear(v: View, daily: DailyInfo, explain: string): string {
  return `<h2>${daily.practice ? '練習問題クリア' : `本日の感染 #${daily.number} 駆除完了`}</h2><p>${esc(v.stage.clear)}</p>
    <p class="score">手数 <b>${v.state.turns}</b>（目安 ${daily.par}）<br>再起動 ${v.state.reboots}回 ／ ヒント ${v.hintsShown}回 ／ 失敗 ${daily.fails}回
    ${daily.practice ? '' : `<br>🔥 連続 <b>${daily.streak}</b>日`}</p>${explain}
    <div class="row center">${daily.practice ? '' : btn('share', '', '結果を共有', 'class="primary"')}${btn('practice', '', '練習問題をもう1問', daily.practice ? 'class="primary"' : '')}${btn('close', '', '閉じる')}</div>
    <p role="status">${esc(daily.shared)}</p>`;
}

/** 章の選択。毎日版では、日付と練習問題のボタンになる */
function chapterPicker(v: View): string {
  if (v.daily) {
    return `<div class="row"><span class="daily-head">${v.daily.practice ? '練習問題' : `#${v.daily.number} ／ 🔥 連続 ${v.daily.streak}日${v.daily.cleared ? ' ／ ✅ クリア済み' : ''}`}</span>
      ${v.daily.practice ? btn('daily', '', '本日の問題へ') : ''}${btn('practice', '', '🎲 練習問題')}</div>`;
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

export function pageHtml(v: View): string {
  const stage = v.stage;
  const open = v.selected && exists(v, v.selected) ? fileById(v, v.selected) : null;
  const mode = modeOf(v.index);
  const tabs = TABS.filter(([id]) => id !== 'net' || stage.connections);
  const modes = (['easy', 'hard'] as const).map((m) =>
    btn('jump', String(firstOf(m) + v.reached[m]), m === 'easy' ? 'やさしい' : '🔥 むずかしい', m === mode ? 'class="on"' : '')).join('')
    + btn('daily', '', '📅 本日の感染', mode === 'daily' ? 'class="on"' : '');
  return `
    <header><div class="topbar"><div class="row modes">${modes}</div>${chapterPicker(v)}
      <div class="row">${btn('network', '', v.state.online ? '🌐 ネットワーク：接続中' : '⛔ ネットワーク：切断', v.state.online ? '' : 'class="off"')}${btn('mute', '', isMuted() ? '🔇' : '🔊', 'aria-label="音の切り替え"')}</div></div>
      <h1>${stage.title}</h1><p>${stage.brief}</p>
      ${stage.limit === undefined ? '' : `<p class="limit">⏳ 残り操作 ${Math.max(0, stage.limit - v.state.turns)} 回</p>`}</header>
    ${v.voice ? `<p class="voice" role="status">&gt; ${esc(v.voice)}</p>` : ''}
    <nav>${tabs.map(([id, label]) => btn('tab', id, label, id === v.tab ? 'class="on"' : '')).join('')}</nav>
    <main><section>${bodyHtml(v)}</section><aside>${open ? properties(v, open) : '<p class="empty">「調べる」か「開く」で、ファイルの詳細がここに出ます。</p>'}</aside></main>
    <footer>
      <p class="message" role="status">${esc(v.message)}</p>
      <div class="row">${btn('hint', '', `💡 ヒント (${v.hintsShown}/${stage.hints.length})`, v.hintsShown >= stage.hints.length ? 'disabled' : '')}${btn('restart', '', v.daily ? '最初からやり直す' : 'この章をやり直す')}${btn('reboot', '', '🔄 再起動して確認', 'class="primary"')}</div>
      ${stage.hints.slice(0, v.hintsShown).map((h) => `<p class="hint">💡 ${esc(h)}</p>`).join('')}
    </footer>
    ${overlayHtml(v)}`;
}
