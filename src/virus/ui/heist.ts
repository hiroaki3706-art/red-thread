// 攻防戦の画面。攻撃側はコンソール、防御側は監視ウィンドウ。
import { formatTime } from '../online/match';
import {
  DISGUISES, DURATION, LEGIT_LINKS, LEGIT_PROCS, LURES, WIN_DAMAGE, bruteSeconds, damageOf, encryptSeconds, linked, mailSeconds, scanSeconds,
  type DefenseId, type Heist, type Side, type Task,
} from '../heist/engine';
import { UPGRADES } from '../base/profile';
import { advise } from '../heist/guide';
import { btn, esc } from './html';

export interface HeistView {
  state: Heist;
  side: Side;
  cpu: boolean;
  host: boolean;
  /** 自分の直前の操作が通らなかった理由 */
  error: string;
  disguise: number;
  gain: string;
  /** 切断など、続けられない理由 */
  lost: string;
  /** 説明を読み終えたか。両方がそろうまで時間は進まない */
  ready: boolean;
  rivalReady: boolean;
}

const TASK_NAMES: Record<Task['name'], string> = {
  brute: '総当たり', scan: '偵察', persist: '自動起動に登録', rotate: 'IPを変更', password: 'パスワードを変更', encrypt: '暗号化', antivirus: 'ウイルススキャン',
};
/** スマホでは画面が長いので、[ウィンドウ名, ボタンの表示] で飛べるようにする */
const JUMPS: Record<Side, [string, string][]> = {
  attacker: [['侵入', '侵入'], ['操作', '操作'], ['標的のファイル', 'ファイル'], ['攻撃コンソール', '記録']],
  defender: [['対策', '対策'], ['受信トレイ', 'メール'], ['タスク マネージャー', 'タスク'], ['ネットワーク接続', '通信'], ['自動起動', '起動'], ['守るファイル', 'ファイル'], ['イベント ビューアー', 'ログ']],
};
const ALERT_SECONDS = 7;
const win = (title: string, body: string, cls = '') => `<div class="window ${cls}" data-win="${title}"><div class="titlebar"><span>${title}</span><span aria-hidden="true">— ▢ ✕</span></div><div class="window-body" data-scroll="${title}">${body}</div></div>`;
const rows = (items: string[], empty: string) => (items.length ? `<ul class="list">${items.join('')}</ul>` : `<p class="empty">${empty}</p>`);
const progress = (sent: number, size: number) => `<progress max="${size}" value="${sent}"></progress>`;

function attackerHtml(v: HeistView): string {
  const h = v.state;
  const online = linked(h);
  const inside = Boolean(h.implant?.running);
  const disguises = DISGUISES.map((name, i) => btn('disguise', String(i), name, i === v.disguise ? 'class="on"' : '')).join('');
  const entry = inside ? `<p>✅ 侵入中：<b>${esc(h.implant?.name ?? '')}</b>（接続元 ${h.ip}）</p>`
    : `<p>① 化ける名前</p><div class="row">${disguises}</div><p>② 入り方（メールは約${mailSeconds(h.defense)}秒で開かれる）</p>
      ${LURES.map((l, i) => `<div class="row">${btn('h-phish', String(i), `📧 「${l.subject}」<small>${l.from}</small>`, 'class="wide"')}</div>`).join('')}
      <div class="row">${btn('h-brute', '', `🔑 パスワード総当たり（${bruteSeconds(h.defense)}秒・記録が残る）`)}</div>`;
  const targets = h.secrets.map((s) => {
    const done = s.sent >= s.size;
    const sending = h.transfer?.id === s.id;
    return `<li><div class="name"><b>${s.name}</b><small>価値 ${s.value}・${s.size}MB ${done ? '✅ 入手' : s.encrypted ? '🔒 暗号化された' : sending ? `↑ ${h.transfer?.speed === 'fast' ? '2.4' : '0.9'} MB/s` : ''}</small></div>${progress(s.sent, s.size)}
      <div class="row">${done || s.encrypted ? '' : sending ? btn('h-stop', '', '中止') : btn('h-fast', s.id, '高速', online ? '' : 'disabled') + btn('h-stealth', s.id, 'こっそり', online ? '' : 'disabled')}</div></li>`;
  });
  const actions = [
    btn('h-scan', '', '🔍 偵察', h.scanned || !online ? 'disabled' : 'class="primary"'),
    btn('h-persist', '', '📌 自動起動に登録', !online || h.implant?.autorun ? 'disabled' : ''),
    btn('h-rotate', '', `🌐 IPを変える${h.blocked.includes(h.ip) ? '（遮断中！）' : ''}`, h.blocked.includes(h.ip) ? 'class="primary"' : ''),
  ].join('');
  return `<div class="deck attack">${win('侵入', entry)}${win('操作', `<div class="row">${actions}</div>`)}
    ${win('標的のファイル', h.scanned ? rows(targets, '') : '<p class="empty">侵入して偵察すると、盗めるファイルが見えます。</p>')}
    ${win('攻撃コンソール', `<pre class="cmd">${esc(h.attackLog.slice(-9).join('\n'))}</pre>`, 'dark')}</div>`;
}

function defenderHtml(v: HeistView): string {
  const h = v.state;
  const i = h.implant;
  const mails = h.mails.map((m) => `<li><div class="name"><b>${esc(m.subject)}</b><small>差出人: ${esc(m.from)}<br>${esc(m.body)}<br>📎 ${esc(m.attachment)}</small>${m.evil && h.defense.filter >= 2 ? '<small class="flag">⚠️ 外部の見慣れない送信元です</small>' : ''}</div>${btn('h-trash', String(m.id), '削除', 'class="danger"')}</li>`);
  const procs = [...LEGIT_PROCS, ...(i?.running ? [i] : [])].sort((a, b) => a.pid - b.pid).map((p) => {
    const found = i && p.pid === i.pid && i.found;
    return `<li class="${found ? 'found' : ''}"><div class="name"><b>${esc(p.name)}</b><small>PID ${p.pid}<br>${esc(p.path)}${found ? '<br>⚠️ ウイルスとして検出' : ''}</small></div>${btn('h-kill', String(p.pid), '終了', 'class="danger"')}</li>`;
  });
  const links = [
    ...LEGIT_LINKS.map((l) => ({ ip: l.ip, pid: l.pid, size: l.pid === 4088 ? `${200 + h.time * 3}MB` : `${1 + (h.time % 7)}MB` })),
    ...(linked(h) ? [{ ip: h.ip, pid: i?.pid ?? 0, size: `${Math.round(h.secrets.reduce((sum, s) => sum + s.sent, 0))}MB` }] : []),
  ].filter((l) => h.online && !h.blocked.includes(l.ip)).sort((a, b) => a.pid - b.pid)
    .map((l) => `<li><div class="name"><b>${l.ip}</b><small>PID ${l.pid}・送信 ${l.size}</small></div>${btn('h-block', l.ip, '遮断')}</li>`);
  const autoruns = [{ name: 'OneDrive', path: 'C:\\Program Files\\OneDrive' }, { name: 'BackupAgent', path: 'C:\\Program Files\\BackupCo' },
    ...(i?.autorun ? [{ name: i.name, path: i.path }] : [])]
    .map((a) => `<li><div class="name"><b>${esc(a.name)}</b><small>HKCU\\...\\Run → ${esc(a.path)}</small></div>${btn('h-unrun', a.name, '削除', 'class="danger"')}</li>`);
  const secrets = h.secrets.map((s) => `<li><div class="name"><b>${s.encrypted ? '🔒 ' : ''}${s.name}</b><small>価値 ${s.value}</small></div>${s.encrypted ? '<small>保護済み</small>' : btn('h-encrypt', s.id, `暗号化（${encryptSeconds(h.defense)}秒）`)}</li>`);
  const tools = [
    i?.found ? btn('h-quarantine', '', '🚨 隔離して駆除', 'class="urgent"') : btn('h-antivirus', '', `🛡 ウイルススキャン（${scanSeconds(h.defense)}秒）`),
    btn('h-password', '', h.passwordLock ? `🔑 変更済み（${h.passwordLock}秒）` : '🔑 パスワード変更（8秒）', h.passwordLock ? 'disabled' : ''),
    btn('h-network', '', h.online ? '🌐 通信を切る（損害が増え続ける）' : '⛔ 通信をつなぐ', h.online ? '' : 'class="off"'),
  ].join('');
  return `<div class="deck defend">${win('対策', `<div class="row">${tools}</div>`, 'toolbar')}
    ${win('受信トレイ', rows(mails, 'メールはありません。'))}${win('タスク マネージャー', rows(procs, ''))}
    ${win('ネットワーク接続', rows(links, h.online ? '接続はありません。' : '切断中です。'))}${win('自動起動', rows(autoruns, ''))}
    ${win('守るファイル', rows(secrets, ''))}${win('イベント ビューアー', `<ol class="log">${h.log.slice(-10).reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`)}</div>`;
}

/** 守る側に、次に強化するとよい対策を1つ挙げる */
function tipHtml(v: HeistView): string {
  const h = v.state;
  if (v.side !== 'defender' || !h.secrets.some((s) => s.sent > 0)) return '';
  const log = h.log.join('\n');
  const id: DefenseId = log.includes('ID 4624') ? 'auth' : log.includes('添付ファイル') ? 'filter' : 'antivirus';
  return `<p class="hint">次の対策：マイPCの「${UPGRADES[id].icon} ${UPGRADES[id].name}」を強化すると防ぎやすくなります。</p>`;
}

function briefingHtml(v: HeistView): string {
  const attacker = v.side === 'attacker';
  const steps = attacker
    ? ['<b>侵入する</b>：偽メールか、パスワード総当たり', '<b>偵察する</b>：盗めるファイルが見えるようになる', '<b>盗む</b>：「高速」は警告が出る。「こっそり」は遅いが気づかれにくい']
    : ['<b>入口をふさぐ</b>：怪しいメールを削除。総当たりにはパスワード変更', '<b>追い出す</b>：見慣れないプロセスを終了・通信を遮断・自動起動を削除（スキャン→隔離でもOK）', '<b>守る</b>：大事なファイルは暗号化すれば盗まれない'];
  const waiting = v.ready ? '<p>相手の準備を待っています…</p>' : btn('h-ready', '', '始める', 'class="primary"');
  return `<div class="overlay"><div class="dialog briefing" role="dialog">
    <h2>${attacker ? '😈 あなたは攻撃側' : '🛡 あなたは防御側'}</h2>
    <p>3分後の<b>被害が${WIN_DAMAGE}以上なら攻撃側、未満なら防御側</b>の勝ちです。</p>
    <ol>${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    <p class="hint">迷ったら、画面上の「次にやること」を見てください。青く光るウィンドウが操作する場所です。${attacker ? '' : '<br>正規のものを消すと損害になります。'}</p>
    <div class="row center">${waiting}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

function toastsHtml(v: HeistView): string {
  const h = v.state;
  const toasts = h.alerts.filter((a) => a.side === v.side && h.time - a.time < ALERT_SECONDS).slice(-3)
    .map((a) => `<button type="button" class="toast level-${a.level} ${h.time - a.time < 1 ? 'new' : ''}" data-act="h-jump" data-id="${a.win}">
      <small>${v.side === 'attacker' ? '攻撃コンソール' : 'セキュリティの通知'}</small><b>${esc(a.title)}</b><span>${esc(a.text)}</span></button>`).join('');
  return `<div class="toasts" role="status">${toasts}</div>`;
}

function resultHtml(v: HeistView): string {
  const h = v.state;
  const won = h.winner === v.side;
  const list = h.secrets.map((s) => `<li>${s.name}：${s.sent >= s.size ? '盗まれた' : s.sent > 0 ? `${Math.round((s.sent / s.size) * 100)}% 流出` : '無事'}</li>`).join('');
  return `<div class="overlay"><div class="dialog" role="dialog"><h2>${won ? '🏆 あなたの勝ち' : '💀 あなたの負け'}</h2>
    <p class="score">被害 <b>${damageOf(h)}</b> / 100（${WIN_DAMAGE}以上で攻撃側の勝ち）<br>業務の損害 ${Math.round(h.penalty)}</p>
    <div class="explain"><ul>${list}</ul></div>${tipHtml(v)}${v.gain ? `<p>${v.gain}</p>` : ''}
    <div class="row center">${v.cpu || v.host ? btn('h-again', '', '役を交代してもう1戦', 'class="primary"') : '<p>部屋を作った人が次の試合を始めるのを待っています…</p>'}${v.cpu ? btn('base', '', '💻 守りを強化') : ''}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

export function heistHtml(v: HeistView): string {
  const h = v.state;
  const task = h.tasks[v.side];
  const damage = damageOf(h);
  const advice = advise(h, v.side);
  const started = v.ready && (h.time > 0 || v.rivalReady);
  const body = (v.side === 'attacker' ? attackerHtml(v) : defenderHtml(v))
    .replace(`data-win="${advice.win}"`, `data-win="${advice.win}" data-focus`);
  const error = v.lost || v.error;
  return `<div class="heist ${v.side}">
    <div class="online battle">
      <div class="hud"><div class="clockline">⏱ <b>${formatTime((DURATION - h.time) * 1000)}</b> ${v.side === 'attacker' ? '😈 攻撃側' : '🛡 防御側'}${v.cpu ? '（CPU戦）' : ''}</div>
        <div class="race"><span>被害</span><div class="meter"><progress max="100" value="${damage}" aria-label="被害"></progress><i style="left:${WIN_DAMAGE}%" title="勝敗ライン"></i></div><span><b>${damage}</b> / ライン${WIN_DAMAGE}</span></div>
        ${btn('home', '', 'やめる')}</div>
      <div class="guide"><span>次にやること</span> ${btn('h-jump', advice.win, advice.text)}${task ? `<em>⏳ ${TASK_NAMES[task.name]}中…あと${task.left}秒</em>` : ''}</div>
      <p class="error" role="alert">${esc(error)}</p>
      <nav class="jumps" aria-label="ウィンドウへ移動">${JUMPS[v.side].map(([title, label]) => btn('h-jump', title, label)).join('')}</nav></div>
    ${body}</div>${h.winner ? resultHtml(v) : started ? toastsHtml(v) : briefingHtml(v)}`;
}
