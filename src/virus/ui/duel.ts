// 対決の画面：仕掛けの設計、待ち合わせ、対決中の表示、結果。
import { ACTIONS, EXTRAS, FOLDERS, MAX_UNITS, NAMES, PERSISTS, planCost, unitCost, type Plan, type Unit } from '../duel/plan';
import { REMOTE_OPS, type RemoteOp } from '../duel/rules';
import { formatTime } from '../online/match';
import { btn, esc } from './html';

export type DuelMode = 'cpu' | 'local' | 'online';

export interface Duel {
  mode: DuelMode;
  /** この画面の役 */
  role: 'attacker' | 'defender';
  limit: number;
  /** 使った秒数（通信を切っている間は速く進む） */
  used: number;
  remoteLeft: number;
  cooldown: number;
  result: { cleared: boolean; reason: string; gain: string } | null;
}

export interface Builder {
  plan: Plan;
  budget: number;
  error: string;
  /** 相手に渡す準備ができた（同じ端末で遊ぶとき） */
  ready: boolean;
  mode: DuelMode;
  /** 相手の完成を待っている */
  waiting: boolean;
}

const options = (table: Record<string, { label: string; cost: number; note: string }>, selected: string) =>
  Object.entries(table).map(([id, o]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${o.label}（${o.cost}）- ${o.note}</option>`).join('');

function unitHtml(u: Unit, i: number): string {
  const select = (field: string, label: string, table: Record<string, { label: string; cost: number; note: string }>, value: string) =>
    `<label>${label}<select name="${field}-${i}" data-unit="${i}" data-field="${field}">${options(table, value)}</select></label>`;
  const extras = Object.entries(EXTRAS).map(([id, e]) =>
    `<label class="part"><input type="checkbox" name="${id}-${i}" data-unit="${i}" data-extra="${id}" ${u.extras.includes(id as Unit['extras'][number]) ? 'checked' : ''}> <b>${e.label}</b>（${e.cost}）<small>${e.note}</small></label>`).join('');
  return `<fieldset class="unit"><legend>仕掛け ${i + 1} 費用 ${unitCost(u)}</legend>
    ${select('name', '偽装する名前', NAMES, u.name)}${select('folder', '隠す場所', FOLDERS, u.folder)}
    ${select('persist', '居座り方', PERSISTS, u.persist)}${select('action', 'すること', ACTIONS, u.action)}
    <details ${u.extras.length ? 'open' : ''}><summary>追加の細工（${u.extras.length}）</summary>${extras}</details>
    ${btn('unit-remove', String(i), 'この仕掛けを外す')}</fieldset>`;
}

export function builderHtml(b: Builder): string {
  if (b.ready) {
    return `<div class="home"><h1 class="logo small">🤝 交代してください</h1><p>仕掛けは準備できました。<br>ここから画面を<b>解除する人</b>に渡してください。</p>
      <div class="row center">${btn('handover', '', '解除を始める', 'class="primary"')}</div></div>`;
  }
  if (b.waiting) {
    return `<div class="home"><h1 class="logo small">⏳ 相手が仕掛けています</h1><p>あなたは<b>解除する側</b>です。相手がウイルスを設計するまで待ってください。</p>
      <div class="row center">${btn('home', '', '対決をやめる')}</div></div>`;
  }
  const spent = planCost(b.plan);
  return `<div class="home"><h1 class="logo small">😈 ウイルスを仕掛ける</h1>
    <p class="wallet">予算 ${b.budget} ／ 使用 <b class="${spent > b.budget ? 'over' : ''}">${spent}</b></p>
    <div class="window panel wide"><div class="titlebar">ビルダー</div><div class="window-body">
      ${b.plan.units.map(unitHtml).join('')}
      <div class="row center">${btn('unit-add', '', '＋ 仕掛けを追加', b.plan.units.length >= MAX_UNITS ? 'disabled' : '')}${btn('launch', '', 'この内容で仕掛ける', 'class="primary"')}</div>
      <p class="error" role="alert">${esc(b.error)}</p></div></div>
    <div class="row center">${btn('home', '', '🏠 やめる')}</div></div>`;
}

export function duelHtml(d: Duel, online: boolean, blocked: string, warnings: number): string {
  const clock = `<div class="clockline">⏱ 残り <b data-live="time">${formatTime((d.limit - d.used) * 1000)}</b><span data-live="drain">${online ? '' : ' ⚠️ 通信を切っている間は2倍の速さで減ります'}</span></div>`;
  if (d.role === 'defender') return `<div class="online">${clock}<p>あなたは<b>解除する側</b>です。${warnings ? `仕掛けは${warnings}つ。` : ''}</p></div>`;
  const ops = (Object.keys(REMOTE_OPS) as RemoteOp[]).map((op) =>
    btn('remote', op, REMOTE_OPS[op], blocked || d.remoteLeft <= 0 || d.cooldown > 0 || d.result ? 'disabled' : '')).join('');
  return `<div class="online">${clock}<p>あなたは<b>仕掛けた側</b>です。相手の端末を見ています。遠隔操作はあと <b>${d.remoteLeft}</b> 回${d.cooldown > 0 ? `（次まで<span data-live="cooldown">${d.cooldown}</span>秒）` : ''}。</p>
    <div class="row">${ops}</div>${blocked ? `<p class="error">${esc(blocked)}</p>` : ''}</div>`;
}

export function duelResultHtml(d: Duel, explain: string): string {
  const r = d.result as NonNullable<Duel['result']>;
  const won = d.mode === 'local' ? null : r.cleared === (d.role === 'defender');
  const head = won === null ? (r.cleared ? '解除する側の勝ち' : '仕掛けた側の勝ち') : won ? '🏆 あなたの勝ち' : '💀 あなたの負け';
  const again = d.mode === 'online' && d.role === 'attacker' ? '' : btn('again', '', d.mode === 'cpu' ? 'もう1戦' : '役を交代してもう1戦', 'class="primary"');
  return `<h2>${head}</h2><p>${esc(r.reason)}</p><p class="score">使った時間 <b>${formatTime(d.used * 1000)}</b></p>${r.gain ? `<p>${r.gain}</p>` : ''}${explain}
    <div class="row center">${again || '<p>解除した人が次の対決を始めるのを待っています…</p>'}${btn('close', '', '閉じる')}${btn('home', '', 'ホームへ')}</div>`;
}
