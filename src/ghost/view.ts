// 状態を受け取って HTML を返すだけ。操作は main.ts が受け付ける。
import { startupPath } from '../virus/console/run';
import { nameOf } from '../virus/rules';
import { GLOSSARY } from '../virus/stages';
import type { Stage, VFile } from '../virus/types';
import { esc } from '../virus/ui/html';
import { BUY_URL, CHAPTERS, FULL_EDITION, TOTAL_CHAPTERS } from './chapters';
import type { Save } from './save';
import { grade, type Session } from './session';

export type Tab = 'processes' | 'files' | 'startups' | 'net' | 'log' | 'words';

export interface Ui {
  tab: Tab;
  showHidden: boolean;
  /** 中身や詳細を開いているファイル */
  open: string | null;
  notice: string;
  /** クリア画面の共有ボタンの結果 */
  shared: string;
}

export const newUi = (): Ui => ({ tab: 'processes', showHidden: false, open: null, notice: '', shared: '' });

const button = (act: string, label: string, extra = '', cls = ''): string =>
  `<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;

export function titleHtml(save: Save): string {
  const resume = save.next > 0 && save.next < CHAPTERS.length;
  return `<main class="title">
    <p class="clock">00:00</p>
    <h1 data-text="GHOST PROCESS">GHOST PROCESS</h1>
    <p class="lead">夜勤のPCに、何かがいる。</p>
    <p class="how">プロセスと記録を読み解いて追い出し、<strong>再起動しても戻ってこなければ</strong>あなたの勝ち。</p>
    <div class="row">
      ${button('start', resume ? `第${save.next + 1}章から続ける` : '夜勤を始める', `data-id="${resume ? save.next : 0}"`, 'primary')}
      ${resume ? button('start', '最初から', 'data-id="0"') : ''}
    </div>
    ${chapterList(save)}
    <p class="small">${FULL_EDITION ? `全${TOTAL_CHAPTERS}章` : `体験版（全${TOTAL_CHAPTERS}章のうち${CHAPTERS.length}章）`}・パソコン推奨・登場するPCやウイルスは架空です</p>
  </main>`;
}

function chapterList(save: Save): string {
  if (!Object.keys(save.grades).length) return '';
  return `<div class="chapters">${CHAPTERS.map((_, i) => {
    const done = save.grades[i];
    return button('start', `${i + 1}<small>${done ?? '—'}</small>`, `data-id="${i}" ${done || i <= save.next ? '' : 'disabled'} aria-label="第${i + 1}章"`);
  }).join('')}</div>`;
}

export function shellHtml(): string {
  return `<div class="game"><header id="bar"></header><section id="work"></section>
    <aside class="voice"><h2>???</h2><div id="chat" aria-live="polite"></div></aside></div><div id="overlay"></div>`;
}

export function barHtml(stage: Stage, session: Session, muted: boolean): string {
  const left = stage.limit === undefined ? '' : `<span class="limit">残り ${stage.limit - session.state.turns} 回</span>`;
  return `${button('title', '← タイトル')}<strong>${esc(stage.title)}</strong>${left}<span class="space"></span>
    ${button('network', `ネットワーク：${session.state.online ? '接続中' : '切断'}`, '', session.state.online ? '' : 'off')}
    ${button('mute', muted ? '音：切' : '音：入')}`;
}

const TABS: [Tab, string][] = [
  ['processes', 'プロセス'], ['files', 'ファイル'], ['startups', '自動起動'], ['net', '通信'], ['log', '記録'], ['words', '用語'],
];
export const tabsFor = (stage: Stage): [Tab, string][] => TABS.filter(([id]) => id !== 'net' || stage.connections);

const fileById = (stage: Stage, id: string): VFile => {
  const found = stage.files.find((f) => f.id === id);
  if (!found) throw new Error(`unknown file: ${id}`);
  return found;
};

export function workHtml(stage: Stage, session: Session, ui: Ui): string {
  const tabs = tabsFor(stage)
    .map(([id, label], i) => button('tab', `<kbd>${i + 1}</kbd>${label}`, `data-id="${id}" aria-selected="${ui.tab === id}"`, 'tab'))
    .join('');
  return `<p class="brief">${esc(stage.brief)}</p>
    <nav>${tabs}</nav>
    <div class="panel">${panelHtml(stage, session, ui)}</div>
    <p class="notice" role="status">${esc(ui.notice)}</p>
    <div class="foot">
      ${button('hint', `ヒント（${session.hints}/${stage.hints.length}）<kbd>H</kbd>`, session.hints >= stage.hints.length ? 'disabled' : '')}
      ${button('undo', '1手戻す <kbd>U</kbd>', session.history.length ? '' : 'disabled')}
      ${button('retry', 'この章をやり直す')}
      <span class="space"></span>
      ${button('reboot', '再起動して確認 <kbd>R</kbd>', '', 'primary')}
    </div>
    ${session.hints ? `<ol class="hints">${stage.hints.slice(0, session.hints).map((h) => `<li>${esc(h)}</li>`).join('')}</ol>` : ''}`;
}

function panelHtml(stage: Stage, session: Session, ui: Ui): string {
  const { state } = session;
  switch (ui.tab) {
    case 'processes': {
      const rows = stage.procs.filter((p) => !p.cloaked && state.procs[p.id] !== 'stopped').map((p) => {
        const file = fileById(stage, p.fileId);
        const asleep = state.procs[p.id] === 'suspended';
        return `<tr class="${asleep ? 'asleep' : ''}"><td>${esc(nameOf(file, state.turns))}</td><td>${p.pid}</td><td>${asleep ? '一時停止中' : '実行中'}</td>
          <td class="acts">${button('open', '調べる', `data-id="${file.id}"`)}${button(asleep ? 'resume' : 'suspend', asleep ? '再開' : '一時停止', `data-id="${p.id}"`)}${button('kill', '終了', `data-id="${p.id}"`, 'danger')}</td></tr>`;
      }).join('');
      return `<table><tr><th>名前</th><th>PID</th><th>状態</th><th></th></tr>${rows}</table>${detailHtml(stage, session, ui)}`;
    }
    case 'files': {
      const rows = stage.files.filter((f) => !state.deleted.includes(f.id) && (ui.showHidden || !f.hidden)).map((f) =>
        `<tr class="${f.hidden ? 'hidden-file' : ''}"><td>${esc(nameOf(f, state.turns))}</td><td class="path">${esc(f.folder)}</td>
          <td class="acts">${button('open', '調べる', `data-id="${f.id}"`)}</td></tr>`).join('');
      return `<label class="check"><input type="checkbox" data-act="hidden" ${ui.showHidden ? 'checked' : ''}> 隠しファイルを表示</label>
        <table><tr><th>名前</th><th>場所</th><th></th></tr>${rows}</table>${detailHtml(stage, session, ui)}`;
    }
    case 'startups': {
      const rows = stage.startups.map((s) => {
        const off = state.disabled.includes(s.id);
        return `<tr class="${off ? 'asleep' : ''}"><td>${esc(s.name)}<small>${s.source}</small></td><td class="path">${esc(startupPath(s))}</td><td>${off ? '無効' : '有効'}</td>
          <td class="acts">${button('open', '調べる', `data-id="${s.fileId}"`)}${button('startup', off ? '有効にする' : '無効にする', `data-id="${s.id}"`, off ? '' : 'danger')}</td></tr>`;
      }).join('');
      return `<table><tr><th>名前</th><th>登録先</th><th>状態</th><th></th></tr>${rows}</table>${detailHtml(stage, session, ui)}`;
    }
    case 'net': {
      const rows = (stage.connections ?? [])
        .filter((c) => state.online && stage.procs.some((p) => p.pid === c.pid && state.procs[p.id] !== 'stopped'))
        .map((c) => `<tr><td>${c.pid}</td><td>${esc(c.dest)}</td></tr>`).join('');
      return `<table><tr><th>PID</th><th>接続先</th></tr>${rows || '<tr><td colspan="2">通信はありません。ネットワークを接続すると表示されます。</td></tr>'}</table>
        <form data-form="pid"><label>PIDを指定して操作 <input name="pid" inputmode="numeric" maxlength="5" autocomplete="off" required></label>
        <button name="do" value="suspend">一時停止</button><button name="do" value="resume">再開</button><button name="do" value="kill" class="danger">終了</button></form>`;
    }
    case 'log':
      return `<ul class="log">${state.log.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`;
    case 'words':
      return `<dl>${GLOSSARY.map(([word, text]) => `<dt>${esc(word)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>`;
  }
}

function detailHtml(stage: Stage, session: Session, ui: Ui): string {
  const { state } = session;
  if (!ui.open || state.deleted.includes(ui.open)) return '';
  const file = fileById(stage, ui.open);
  const locked = Boolean(file.lock) && !state.unlocked.includes(file.id);
  const rows: [string, string][] = [
    ['場所', file.folder], ['署名', file.signer], ['作成日時', file.created], ['サイズ', file.size], ['ハッシュ', file.hash],
  ];
  return `<div class="detail"><h3>${esc(nameOf(file, state.turns))}</h3>
    <dl class="props">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${file.content ? `<pre>${esc(file.content)}</pre>` : ''}
    ${locked ? `<form data-form="unlock" data-id="${file.id}"><label>暗証番号 <input name="code" inputmode="numeric" maxlength="4" autocomplete="off" required></label><button>保護を外す</button></form>` : ''}
    <div class="row">${button('delete', '削除', `data-id="${file.id}"`, 'danger')}${button('repair', '予備から修復', `data-id="${file.id}"`)}${button('close', '閉じる')}</div></div>`;
}

const card = (cls: string, body: string): string => `<div class="modal ${cls}" role="dialog" aria-modal="true"><div class="card">${body}</div></div>`;

export function destroyedHtml(message: string): string {
  return card('bad', `<h2>端末が壊れた</h2><p>${esc(message)}</p>
    <div class="row">${button('undo', '直前に戻る', '', 'primary')}${button('retry', 'この章をやり直す')}</div>`);
}

export function clearedHtml(index: number, session: Session, ui: Ui): string {
  const stage = CHAPTERS[index];
  const last = index === CHAPTERS.length - 1;
  const rank = grade(session.hints, session.mistakes);
  const next = !last ? button('start', '次の夜へ', `data-id="${index + 1}"`, 'primary')
    : button('title', 'タイトルへ', '', FULL_EDITION ? 'primary' : '');
  return card('good', `<p class="rank" aria-label="評価${rank}">${rank}</p><h2>駆除成功</h2>
    <p class="quote">${esc(stage.clear)}</p>
    <h3>何が起きていたのか</h3><ul>${stage.explain.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
    <p class="small">ヒント ${session.hints}回・やり直し ${session.mistakes}回</p>
    ${last && !FULL_EDITION ? upsellHtml() : ''}
    <div class="row">${next}${button('share', '結果をコピー')}</div><p class="small" role="status">${esc(ui.shared)}</p>`);
}

function upsellHtml(): string {
  return `<div class="upsell"><h3>夜は、まだ終わっていない。</h3>
    <p>製品版は全${TOTAL_CHAPTERS}章。親子で増えるもの、外から戻ってくるもの、一覧に映らないもの、そして正体。</p>
    ${BUY_URL ? `<a class="buy" href="${esc(BUY_URL)}" target="_blank" rel="noopener">製品版を手に入れる</a>` : '<p class="small">製品版は準備中です。</p>'}</div>`;
}
