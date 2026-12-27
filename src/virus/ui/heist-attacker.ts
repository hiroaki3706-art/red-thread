// 攻撃側の画面。黒いコンソールから、侵入して持ち出す。
import { SPEED_MB, bruteSeconds, linked, mailSeconds, type Heist, type Secret } from '../heist/engine';
import { DISGUISES, LURES } from '../heist/world';
import { rows, win, type HeistView } from './heist-common';
import { btn, esc } from './html';

function entry(v: HeistView): string {
  const h = v.state;
  if (h.implant?.running) return `<p>✅ 侵入中：<b>${esc(h.implant.name)}</b><br><small>接続元 ${h.ip}${h.admin ? ' ／ 👑 管理者権限' : ' ／ 一般ユーザー権限'}</small></p>`;
  const disguises = DISGUISES.map((d, i) => btn('disguise', String(i), d.name, i === v.disguise ? 'class="on"' : '')).join('');
  const lures = LURES.map((l, i) => `<div class="row">${btn('h-phish', String(i), `📧 「${l.subject}」<small>差出人: ${l.from} ／ 添付: ${l.attachment}</small>`, 'class="wide"')}</div>`).join('');
  const brute = h.account ? '🚪 隠しアカウントでログイン（5秒・静か）' : `🔑 パスワード総当たり（${bruteSeconds(h.defense)}秒・記録が残る）`;
  return `<p>① 化ける名前</p><div class="row">${disguises}</div><p>② 入り方（メールは約${mailSeconds(h.defense)}秒で開かれる）</p>${lures}<div class="row">${btn('h-brute', '', brute)}</div>`;
}

function operations(h: Heist): string {
  const online = linked(h);
  const op = (act: string, label: string, note: string, disabled: boolean, primary = false) =>
    btn(act, '', `${label}<small>${note}</small>`, disabled ? 'disabled' : primary ? 'class="primary"' : '');
  return `<div class="ops">${[
    op('h-scan', '🔍 偵察', 'ファイルを探す', h.scanned || !online, !h.scanned && online),
    op('h-persist', '📌 自動起動', '終了されても戻る', !online || Boolean(h.implant?.autorun)),
    op('h-escalate', '👑 権限昇格', '10秒', !online || h.admin),
    op('h-account', '👤 隠しアカウント', '要管理者・次から静かに入れる', !online || !h.admin || h.account),
    op('h-wipe', '🧹 ログ消去', '要管理者・記録を消す', !online || !h.admin),
    op('h-keylog', '⌨️ キー記録', '18秒・暗号化を破る', !online || h.keylog),
    op('h-rotate', '🌐 IPを変える', h.blocked.includes(h.ip) ? '遮断されています' : '接続元を変える', false, h.blocked.includes(h.ip)),
  ].join('')}</div>`;
}

function target(h: Heist, s: Secret): string {
  const online = linked(h);
  const done = s.sent >= s.size;
  const sending = h.transfer?.id === s.id ? h.transfer : null;
  const locked = s.encrypted && !h.keylog;
  const state = done ? '✅ 入手' : sending ? `↑ ${SPEED_MB[sending.speed]} MB/s` : locked ? '🔒 暗号化' : s.checked ? (s.decoy ? '⚠️ 囮' : '本物') : '';
  const off = online ? '' : 'disabled';
  const actions = done ? '' : sending ? btn('h-stop', '', '中止') : [
    s.checked ? '' : btn('h-peek', s.id, '中身を確認', off),
    s.packed ? '' : btn('h-pack', s.id, '圧縮', off),
    locked ? '' : btn('h-fast', s.id, '高速', off) + btn('h-stealth', s.id, 'こっそり', off),
  ].join('');
  return `<li><div class="name"><b>${esc(s.name)}</b><small>価値 ${s.value}・${s.size}MB${s.packed ? '（圧縮済）' : ''} ${state}</small></div>
    <progress max="${s.size}" value="${s.sent}" aria-label="${esc(s.name)}の持ち出し"></progress><div class="row">${actions}</div></li>`;
}

export function attackerHtml(v: HeistView): string {
  const h = v.state;
  return `<div class="deck attack">${win('侵入', entry(v), 'area-entry')}${win('操作', operations(h), 'area-ops')}
    ${win('標的のファイル', h.scanned ? rows(h.secrets.map((s) => target(h, s)), '') : '<p class="empty">侵入して偵察すると、盗めるファイルが見えます。</p>', 'area-files')}
    ${win('攻撃コンソール', `<pre class="cmd">${esc(h.attackLog.slice(-22).join('\n'))}</pre>`, 'area-console')}</div>`;
}
