// 状態を受け取って HTML を返すだけ。操作は main.ts が受け付ける。
import { isMuted } from '../audio';
import { GLOSSARY, STAGES } from './stages';
import type { State, VFile } from './types';

export type Tab = 'procs' | 'files' | 'startups' | 'log' | 'words';
export type Overlay = 'greeting' | 'destroyed' | 'cleared' | null;

export interface View {
  index: number;
  reached: number;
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

const TABS: [Tab, string][] = [['procs', 'タスクマネージャー'], ['files', 'ファイル'], ['startups', '自動起動'], ['log', 'イベントログ'], ['words', '❓ 用語']];

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const btn = (act: string, id: string, label: string, extra = '') =>
  `<button data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
const fileById = (v: View, id: string) => STAGES[v.index].files.find((f) => f.id === id) as VFile;
const exists = (v: View, id: string) => !v.state.deleted.includes(id);
const flag = (v: View, id: string) => (v.marks.has(id) ? '<span class="flag">⚑</span>' : '');

function properties(v: View, f: VFile): string {
  const locked = f.lock && !v.state.unlocked.includes(f.id);
  return `<div class="props"><h3>${esc(f.name)}</h3><dl>
    <dt>場所</dt><dd>${esc(f.folder)}</dd><dt>署名</dt><dd>${esc(f.signer)}</dd>
    <dt>作成日時</dt><dd>${f.created}</dd><dt>サイズ</dt><dd>${f.size}</dd><dt>ハッシュ</dt><dd>${f.hash}</dd></dl>
    ${f.content ? `<pre>${esc(f.content)}</pre>` : ''}
    ${locked ? `<form data-unlock="${f.id}" class="row"><input name="code" inputmode="numeric" maxlength="4" placeholder="4桁の番号" aria-label="暗証番号" autocomplete="off"><button>保護を外す</button></form>` : ''}
    <div class="row">${btn('mark', f.id, v.marks.has(f.id) ? '⚑ 印を外す' : '⚑ 怪しい印')}${btn('delete', f.id, '削除する', 'class="danger"')}</div></div>`;
}

function procsHtml(v: View): string {
  const rows = STAGES[v.index].procs.filter((p) => v.state.procs[p.id] !== 'stopped').map((p) => {
    const f = fileById(v, p.fileId);
    const asleep = v.state.procs[p.id] === 'suspended';
    return `<li class="${asleep ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<b>${esc(f.name)}</b><small>PID ${p.pid}${asleep ? '・一時停止中' : ''}</small></div>
      <div class="row">${btn('open', f.id, '調べる')}${btn(asleep ? 'resume' : 'suspend', p.id, asleep ? '再開' : '一時停止')}${btn('kill', p.id, '終了', 'class="danger"')}</div></li>`;
  });
  return `<ul class="list">${rows.join('')}</ul>`;
}

function filesHtml(v: View): string {
  const visible = STAGES[v.index].files.filter((f) => exists(v, f.id) && (v.showHidden || !f.hidden));
  const folders = Array.from(new Set(visible.map((f) => f.folder))).sort();
  return `<label class="check"><input type="checkbox" name="hidden" data-act="hidden" ${v.showHidden ? 'checked' : ''}> 隠しファイルを表示</label>
    ${folders.map((folder) => `<h4>📁 ${esc(folder)}</h4><ul class="list">${visible.filter((f) => f.folder === folder).map((f) =>
      `<li class="${f.hidden ? 'asleep' : ''}"><div class="name">${flag(v, f.id)}<b>${esc(f.name)}</b><small>${f.created}</small></div>${btn('open', f.id, '開く')}</li>`,
    ).join('')}</ul>`).join('')}`;
}

function startupsHtml(v: View): string {
  return `<ul class="list">${STAGES[v.index].startups.map((s) => {
    const off = v.state.disabled.includes(s.id);
    const f = fileById(v, s.fileId);
    return `<li class="${off ? 'asleep' : ''}"><div class="name"><b>${esc(s.name)}</b><small>${s.source} → ${esc(f.name)}${exists(v, f.id) ? '' : '（削除済み）'}</small></div>
      <div class="row">${exists(v, f.id) ? btn('open', f.id, '調べる') : ''}${btn('startup', s.id, off ? '有効にする' : '無効にする')}</div></li>`;
  }).join('')}</ul>`;
}

function bodyHtml(v: View): string {
  if (v.tab === 'procs') return procsHtml(v);
  if (v.tab === 'files') return filesHtml(v);
  if (v.tab === 'startups') return startupsHtml(v);
  if (v.tab === 'words') return `<dl class="words">${GLOSSARY.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl>`;
  return `<ol class="log">${v.state.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`;
}

function overlayHtml(v: View): string {
  const stage = STAGES[v.index];
  if (!v.overlay) return '';
  if (v.overlay === 'greeting') {
    return `<div class="overlay"><div class="dialog terminal" role="dialog"><h2>${stage.title}</h2>
      <p class="speech">&gt; ${esc(stage.greeting)}</p>${btn('begin', '', '調べ始める', 'class="primary"')}</div></div>`;
  }
  if (v.overlay === 'destroyed') {
    return `<div class="overlay"><div class="dialog bsod" role="dialog"><h2>システム破損</h2><p>${esc(v.message)}</p>
      ${btn('restart', '', 'この章をやり直す', 'class="primary"')}</div></div>`;
  }
  const last = v.index === STAGES.length - 1;
  return `<div class="overlay"><div class="dialog" role="dialog"><h2>${last ? '全章クリア' : '駆除完了'}</h2><p>${esc(stage.clear)}</p>
    <div class="explain"><h3>何が起きていたのか</h3><ul>${stage.explain.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
    <p>再起動 ${v.state.reboots}回 ／ ヒント ${v.hintsShown}回</p>
    ${last ? btn('jump', '0', '最初から遊ぶ', 'class="primary"') : btn('jump', String(v.index + 1), '次の章へ ▶', 'class="primary"')}</div></div>`;
}

export function pageHtml(v: View): string {
  const stage = STAGES[v.index];
  const open = v.selected && exists(v, v.selected) ? fileById(v, v.selected) : null;
  const chapters = STAGES.map((s, i) => `<option value="${i}" ${i === v.index ? 'selected' : ''} ${i > v.reached ? 'disabled' : ''}>${i > v.reached ? `第${i + 1}章：？？？` : s.title}</option>`).join('');
  return `
    <header><div class="topbar"><select name="chapter" data-chapter aria-label="章を選ぶ">${chapters}</select>
      <div class="row">${btn('network', '', v.state.online ? '🌐 ネットワーク：接続中' : '⛔ ネットワーク：切断', v.state.online ? '' : 'class="off"')}${btn('mute', '', isMuted() ? '🔇' : '🔊', 'aria-label="音の切り替え"')}</div></div>
      <h1>${stage.title}</h1><p>${stage.brief}</p></header>
    ${v.voice ? `<p class="voice" role="status">&gt; ${esc(v.voice)}</p>` : ''}
    <nav>${TABS.map(([id, label]) => btn('tab', id, label, id === v.tab ? 'class="on"' : '')).join('')}</nav>
    <main><section>${bodyHtml(v)}</section><aside>${open ? properties(v, open) : '<p class="empty">「調べる」か「開く」で、ファイルの詳細がここに出ます。</p>'}</aside></main>
    <footer>
      <p class="message" role="status">${esc(v.message)}</p>
      <div class="row">${btn('hint', '', `💡 ヒント (${v.hintsShown}/${stage.hints.length})`, v.hintsShown >= stage.hints.length ? 'disabled' : '')}${btn('restart', '', 'この章をやり直す')}${btn('reboot', '', '🔄 再起動して確認', 'class="primary"')}</div>
      ${stage.hints.slice(0, v.hintsShown).map((h) => `<p class="hint">💡 ${esc(h)}</p>`).join('')}
    </footer>
    ${overlayHtml(v)}`;
}
