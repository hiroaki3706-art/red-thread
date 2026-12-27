import './style.css';
import { deleteFile, initialState, kill, reboot, setSuspended, toggleStartup } from './rules';
import { GLOSSARY, STAGES } from './stages';
import type { Result, State, VFile } from './types';

type Tab = 'procs' | 'files' | 'startups' | 'log' | 'words';
const TABS: [Tab, string][] = [['procs', 'タスクマネージャー'], ['files', 'ファイル'], ['startups', '自動起動'], ['log', 'イベントログ'], ['words', '❓ 用語']];
const SAVE_KEY = 'virus-stage';

const app = document.getElementById('app') as HTMLElement;

function savedStage(): number {
  try {
    return Math.min(STAGES.length - 1, Math.max(0, Number(localStorage.getItem(SAVE_KEY)) || 0));
  } catch {
    return 0;
  }
}

let index = savedStage();
let state: State = initialState(STAGES[index]);
let tab: Tab = 'procs';
let selected: string | null = null;
let showHidden = false;
let hintsShown = 0;
let marks = new Set<string>();
let message = '';
let ending: 'destroyed' | 'cleared' | null = null;

const stage = () => STAGES[index];
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const btn = (act: string, id: string, label: string, extra = '') =>
  `<button data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
const fileById = (id: string) => stage().files.find((f) => f.id === id) as VFile;
const exists = (id: string) => !state.deleted.includes(id);

function properties(f: VFile): string {
  return `<div class="props"><h3>${esc(f.name)}</h3><dl>
    <dt>場所</dt><dd>${esc(f.folder)}</dd><dt>署名</dt><dd>${esc(f.signer)}</dd>
    <dt>作成日時</dt><dd>${f.created}</dd><dt>サイズ</dt><dd>${f.size}</dd><dt>ハッシュ</dt><dd>${f.hash}</dd></dl>
    ${f.content ? `<pre>${esc(f.content)}</pre>` : ''}
    <div class="row">${btn('mark', f.id, marks.has(f.id) ? '⚑ 印を外す' : '⚑ 怪しい印')}${btn('delete', f.id, '削除する', 'class="danger"')}</div></div>`;
}

const flag = (id: string) => (marks.has(id) ? '<span class="flag">⚑</span>' : '');

function procsHtml(): string {
  const rows = stage().procs.filter((p) => state.procs[p.id] !== 'stopped').map((p) => {
    const f = fileById(p.fileId);
    const asleep = state.procs[p.id] === 'suspended';
    return `<li class="${asleep ? 'asleep' : ''}"><div class="name">${flag(f.id)}<b>${esc(f.name)}</b><small>PID ${p.pid}${asleep ? '・一時停止中' : ''}</small></div>
      <div class="row">${btn('open', f.id, '調べる')}${btn(asleep ? 'resume' : 'suspend', p.id, asleep ? '再開' : '一時停止')}${btn('kill', p.id, '終了', 'class="danger"')}</div></li>`;
  });
  return `<ul class="list">${rows.join('')}</ul>`;
}

function filesHtml(): string {
  const visible = stage().files.filter((f) => exists(f.id) && (showHidden || !f.hidden));
  const folders = Array.from(new Set(visible.map((f) => f.folder))).sort();
  return `<label class="check"><input type="checkbox" data-act="hidden" ${showHidden ? 'checked' : ''}> 隠しファイルを表示</label>
    ${folders.map((folder) => `<h4>📁 ${esc(folder)}</h4><ul class="list">${visible.filter((f) => f.folder === folder).map((f) =>
      `<li class="${f.hidden ? 'asleep' : ''}"><div class="name">${flag(f.id)}<b>${esc(f.name)}</b><small>${f.created}</small></div>${btn('open', f.id, '開く')}</li>`,
    ).join('')}</ul>`).join('')}`;
}

function startupsHtml(): string {
  return `<ul class="list">${stage().startups.map((s) => {
    const off = state.disabled.includes(s.id);
    const f = fileById(s.fileId);
    return `<li class="${off ? 'asleep' : ''}"><div class="name"><b>${esc(s.name)}</b><small>${s.source} → ${esc(f.name)}${exists(f.id) ? '' : '（削除済み）'}</small></div>
      <div class="row">${exists(f.id) ? btn('open', f.id, '調べる') : ''}${btn('startup', s.id, off ? '有効にする' : '無効にする')}</div></li>`;
  }).join('')}</ul>`;
}

function render(): void {
  const s = stage();
  const body = tab === 'procs' ? procsHtml() : tab === 'files' ? filesHtml() : tab === 'startups' ? startupsHtml()
    : tab === 'words' ? `<dl class="words">${GLOSSARY.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl>`
    : `<ol class="log">${state.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`;
  const open = selected && exists(selected) ? fileById(selected) : null;
  app.innerHTML = `
    <header><h1>${s.title}</h1><p>${s.brief}</p></header>
    <nav>${TABS.map(([id, label]) => btn('tab', id, label, id === tab ? 'class="on"' : '')).join('')}</nav>
    <main><section>${body}</section><aside>${open ? properties(open) : '<p class="empty">「調べる」か「開く」で、ファイルの詳細がここに出ます。</p>'}</aside></main>
    <footer>
      <p class="message" role="status">${esc(message)}</p>
      <div class="row">${btn('hint', '', `💡 ヒント (${hintsShown}/${s.hints.length})`, hintsShown >= s.hints.length ? 'disabled' : '')}${btn('restart', '', 'この章をやり直す')}${btn('reboot', '', '🔄 再起動して確認', 'class="primary"')}</div>
      ${s.hints.slice(0, hintsShown).map((h) => `<p class="hint">💡 ${esc(h)}</p>`).join('')}
    </footer>
    ${ending ? endingHtml() : ''}`;
}

function endingHtml(): string {
  const cleared = ending === 'cleared';
  const last = index === STAGES.length - 1;
  return `<div class="overlay"><div class="dialog ${cleared ? '' : 'bsod'}" role="dialog">
    <h2>${cleared ? '駆除完了' : 'システム破損'}</h2><p>${esc(message)}</p>
    ${cleared ? `<div class="explain"><h3>何が起きていたのか</h3><ul>${stage().explain.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}
    ${cleared ? `<p>再起動 ${state.reboots}回 ／ ヒント ${hintsShown}回</p>` : ''}
    ${cleared ? (last ? `<p>試作はここまでです。遊んでくれてありがとう。</p>${btn('first', '', '最初から遊ぶ', 'class="primary"')}` : btn('next', '', '次の章へ ▶', 'class="primary"')) : btn('restart', '', 'この章をやり直す', 'class="primary"')}
  </div></div>`;
}

function load(next: number): void {
  index = next;
  try {
    localStorage.setItem(SAVE_KEY, String(index));
  } catch (error) {
    console.warn('Could not save progress', error);
  }
  state = initialState(stage());
  tab = 'procs';
  selected = null;
  showHidden = false;
  hintsShown = 0;
  marks = new Set();
  message = '';
  ending = null;
}

function apply(result: Result): void {
  state = result.state;
  message = result.message;
  if (result.outcome === 'destroyed' || result.outcome === 'cleared') ending = result.outcome;
}

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id ?? '';
  if (act === 'tab') tab = id as Tab;
  else if (act === 'open') selected = id;
  else if (act === 'mark') {
    if (!marks.delete(id)) marks.add(id);
  } else if (act === 'hidden') showHidden = !showHidden;
  else if (act === 'kill') apply(kill(stage(), state, id));
  else if (act === 'suspend' || act === 'resume') apply(setSuspended(stage(), state, id, act === 'suspend'));
  else if (act === 'delete') apply(deleteFile(stage(), state, id));
  else if (act === 'startup') apply(toggleStartup(stage(), state, id));
  else if (act === 'reboot') apply(reboot(stage(), state));
  else if (act === 'hint') hintsShown++;
  else if (act === 'restart') load(index);
  else if (act === 'next') load(index + 1);
  else if (act === 'first') load(0);
  render();
  if (act === 'open') document.querySelector('aside')?.scrollIntoView({ block: 'nearest' });
});

render();
