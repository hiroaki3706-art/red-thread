// 工房の編集画面。入力はそのまま下書きに反映する（data-edit が場所を示す）。
import type { Profile } from '../base/profile';
import { FOLDER_CHOICES, LIMITS, type Custom } from '../maker/custom';
import { btn, esc } from './html';

const text = (path: string, label: string, value: string, max: number, extra = '') =>
  `<label>${label}<input name="${path}" data-edit="${path}" value="${esc(value)}" maxlength="${max}" autocomplete="off" ${extra}></label>`;
const area = (path: string, label: string, value: string, placeholder: string) =>
  `<label>${label}<textarea name="${path}" data-edit="${path}" maxlength="${LIMITS.text}" rows="3" placeholder="${placeholder}">${esc(value)}</textarea></label>`;
const check = (path: string, label: string, on: boolean) =>
  `<label class="inline"><input type="checkbox" name="${path}" data-edit="${path}" ${on ? 'checked' : ''}> ${label}</label>`;
const select = (path: string, label: string, value: string | number, options: [string | number, string][]) =>
  `<label>${label}<select name="${path}" data-edit="${path}">${options.map(([v, t]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const win = (title: string, body: string) => `<div class="window panel wide"><div class="titlebar">${title}</div><div class="window-body maker">${body}</div></div>`;

export function editorHtml(c: Custom, profile: Profile, notice: string): string {
  const others = (i: number): [number, string][] => [[-1, 'いない'], ...c.items.map((x, j): [number, string] => [j, `ウイルス${j + 1}：${x.name}`]).filter(([j]) => j !== i)];
  const items = c.items.map((x, i) => `<fieldset class="unit"><legend>ウイルス${i + 1}</legend>
    ${text(`items.${i}.name`, 'ファイル名（自由に）', x.name, LIMITS.name)}
    ${text(`items.${i}.folder`, '置き場所（自由に・候補から選んでもOK）', x.folder, LIMITS.folder, 'list="folders"')}
    ${text(`items.${i}.signer`, '署名の表示', x.signer, LIMITS.name)}
    <div class="row">${check(`items.${i}.running`, '実行中', x.running)}${check(`items.${i}.hidden`, '隠しファイル', x.hidden)}${check(`items.${i}.cloaked`, '隠れプロセス', x.cloaked)}</div>
    ${select(`items.${i}.behavior`, '時間で起こすこと', x.behavior, [['none', '何もしない'], ['ransom', '書類を暗号化'], ['worm', '自己増殖'], ['popup', '偽の警告'], ['miner', 'CPUを占有'], ['spy', 'データ送信']])}
    ${select(`items.${i}.autorun`, '自動起動', x.autorun, [['none', 'なし'], ['run', 'レジストリ Run'], ['task', 'タスクスケジューラ'], ['download', '外部から再取得']])}
    ${text(`items.${i}.autorunName`, '自動起動の表示名', x.autorunName, LIMITS.name)}
    ${select(`items.${i}.partner`, '起こし合う相棒', x.partner, others(i))}
    ${select(`items.${i}.restores`, '再起動で作り直す相手（タスクのとき）', x.restores, others(i))}
    ${text(`items.${i}.lock`, '削除の暗証番号（4桁・空欄ならなし）', x.lock, 4, 'inputmode="numeric"')}
    ${btn('ed-remove', `items.${i}`, 'このウイルスを消す', 'type="button"')}</fieldset>`).join('');
  const apps = c.apps.map((a, i) => `<fieldset class="unit"><legend>正規ソフト${i + 1}</legend>
    ${text(`apps.${i}.name`, 'ファイル名（怪しい名前にすると罠になる）', a.name, LIMITS.name)}
    ${text(`apps.${i}.folder`, '置き場所', a.folder, LIMITS.folder, 'list="folders"')}
    ${text(`apps.${i}.signer`, '署名の表示', a.signer, LIMITS.name)}${check(`apps.${i}.running`, '実行中', a.running)}
    ${btn('ed-remove', `apps.${i}`, '消す', 'type="button"')}</fieldset>`).join('');
  const notes = c.notes.map((n, i) => `<fieldset class="unit"><legend>メモ${i + 1}</legend>
    ${text(`notes.${i}.name`, 'ファイル名', n.name, LIMITS.name)}${area(`notes.${i}.text`, '中身', n.text, '例：暗証番号は誕生日。母は 0412。')}
    ${btn('ed-remove', `notes.${i}`, '消す', 'type="button"')}</fieldset>`).join('');
  const add = (key: 'items' | 'apps' | 'notes', label: string) =>
    `<div class="row center">${btn('ed-add', key, label, c[key].length >= LIMITS[key] ? 'disabled' : '')}</div>`;
  const works = profile.works.map((w) => `<li><div class="name"><b>${esc(w.title)}</b></div><div class="row">${btn('play-work', w.code, '遊ぶ')}${btn('copy-work', w.code, 'URLをコピー')}</div></li>`).join('');

  return `<div class="home"><h1 class="logo small">🛠 ウイルス工房</h1><p>下書きは自動で保存されます。自分でクリアできたら、URLで配れます。</p>
    <datalist id="folders">${FOLDER_CHOICES.map((f) => `<option value="${esc(f)}"></option>`).join('')}</datalist>
    ${win('物語', `${text('title', 'タイトル', c.title, LIMITS.title)}${text('greeting', 'ウイルスの最初の言葉', c.greeting, LIMITS.words)}
      ${area('log', 'イベントログ（1行に1件・手がかりやひっかけ）', c.log, '例：01:12 見知らぬUSBが接続されました')}
      ${area('hints', 'ヒント（1行に1つ）', c.hints, '例：母の誕生日を思い出して')}`)}
    ${win('ウイルス', items + add('items', '＋ ウイルスを追加'))}
    ${win('正規のソフト（まぎらわしい無実）', apps + add('apps', '＋ 正規ソフトを追加'))}
    ${win('メモ（手がかり・物語）', notes + add('notes', '＋ メモを追加') + check('list', '「正規ファイル一覧.txt」を置く（外すと、手がかりは自分のメモとログだけ）', c.list))}
    <p class="error" role="alert">${esc(notice)}</p>
    <div class="row center">${btn('ed-test', '', '▶ テストプレイ', 'class="primary"')}${btn('ed-reset', '', '下書きを空にする')}${btn('home', '', '🏠 ホームへ')}</div>
    ${win('公開した作品', works ? `<ul class="list">${works}</ul>` : '<p>まだありません。テストプレイでクリアすると、ここに並びます。</p>')}</div>`;
}
