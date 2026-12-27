// 防御側の画面。何も知らせてくれないので、調べて見分ける。
import { encryptSeconds, linked, procsOf, scanSeconds, usersOf, type Heist, type Mail } from '../heist/engine';
import { LEGIT_LINKS, type Link, type Proc } from '../heist/world';
import { facts, rows, win, type HeistView } from './heist-common';
import { btn, esc } from './html';

const inspectButton = (h: Heist, key: string): string => {
  if (h.inspected.includes(key)) return '';
  const busy = h.tasks.defender;
  return busy?.target === key ? '<small class="checking">調査中…</small>' : btn('h-inspect', key, '調べる', busy ? 'disabled' : '');
};

function mail(h: Heist, m: Mail): string {
  const key = `m:${m.id}`;
  const detail = h.inspected.includes(key) ? facts([['アドレス', m.address], ['送信サーバー', m.server], ['本当のファイル名', m.real]]) : '';
  return `<li><div class="name"><b>${esc(m.subject)}</b><small>${esc(m.from)} ／ 📎 ${esc(m.attachment)}<br>${esc(m.body)}</small></div>
    <div class="row">${inspectButton(h, key)}${btn('h-trash', String(m.id), '削除', 'class="danger"')}</div>${detail}</li>`;
}

function proc(h: Heist, p: Proc): string {
  const key = `p:${p.pid}`;
  const found = h.implant?.found && h.implant.pid === p.pid;
  const detail = h.inspected.includes(key)
    ? facts([['場所', p.path], ['署名', p.signer], ['親プロセス', p.parent], ['開始', p.born], ['ハッシュ照会', p.hash]]) : '';
  return `<li class="${found ? 'found' : ''}"><div class="name"><b>${esc(p.name)}</b><small>PID ${p.pid}${found ? ' ⚠️ 脅威' : ''}</small></div>
    <div class="row">${inspectButton(h, key)}${btn('h-kill', String(p.pid), '終了', 'class="danger"')}</div>${detail}</li>`;
}

function links(h: Heist): string[] {
  const sentByAttacker = h.secrets.reduce((sum, s) => sum + s.sent, 0);
  const attacker: Link[] = linked(h) ? [{ ip: h.ip, pid: h.implant?.pid ?? 0, owner: '個人向けレンタルサーバー（利用実績なし）', country: '国外', mbps: 0 }] : [];
  return [...LEGIT_LINKS, ...attacker]
    .filter((l) => h.online && !h.blocked.includes(l.ip))
    .sort((a, b) => a.ip.localeCompare(b.ip))
    .map((l) => {
      const sent = l.mbps ? l.mbps * (h.time + 20) : sentByAttacker + 0.4;
      const key = `c:${l.ip}`;
      const detail = h.inspected.includes(key) ? facts([['持ち主', l.owner], ['国', l.country]]) : '';
      return `<li><div class="name"><b>${l.ip}</b><small>PID ${l.pid} ／ 送信 ${sent.toFixed(1)}MB</small></div>
        <div class="row">${inspectButton(h, key)}${btn('h-block', l.ip, '遮断')}</div>${detail}</li>`;
    });
}

function persistence(h: Heist): string {
  const autoruns = [
    { name: 'OneDrive', path: 'C:\\Users\\night\\AppData\\Local' }, { name: 'BackupAgent', path: 'C:\\Program Files\\BackupCo' }, { name: 'Zoom', path: 'C:\\Users\\night\\AppData\\Roaming' },
    ...(h.implant?.autorun ? [{ name: h.implant.name, path: h.implant.path }] : []),
  ].sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => `<li><div class="name"><b>${esc(a.name)}</b><small>${esc(a.path)}</small></div>${btn('h-unrun', a.name, '削除', 'class="danger"')}</li>`);
  const users = usersOf(h).map((u) => `<li><div class="name"><b>${u.name}</b><small>${u.note} ／ 作成 ${u.born}</small></div>${u.name === 'night' ? '' : btn('h-deluser', u.name, '削除', 'class="danger"')}</li>`);
  return `<h4>自動起動</h4>${rows(autoruns, '')}<h4>ユーザー アカウント</h4>${rows(users, '')}`;
}

export function defenderHtml(v: HeistView): string {
  const h = v.state;
  const busy = h.tasks.defender ? 'disabled' : '';
  const tools = [
    h.implant?.found ? btn('h-quarantine', '', '🚨 隔離して駆除', 'class="urgent"') : btn('h-antivirus', '', `🛡 ウイルススキャン（${scanSeconds(h.defense)}秒）`, busy),
    btn('h-password', '', h.passwordLock ? `🔑 変更済み（${h.passwordLock}秒）` : '🔑 パスワード変更（8秒）', h.passwordLock ? 'disabled' : busy),
    h.secrets.some((s) => s.decoy) ? btn('h-decoy', '', '🪤 囮は設置済み', 'disabled') : btn('h-decoy', '', '🪤 囮ファイルを置く（8秒）', busy),
    btn('h-network', '', h.online ? '🌐 通信を切る（損害が増え続ける）' : '⛔ 通信をつなぐ', h.online ? '' : 'class="off"'),
  ].join('');
  const secrets = h.secrets.map((s) => `<li><div class="name"><b>${s.encrypted ? '🔒 ' : s.decoy ? '🪤 ' : ''}${esc(s.name)}</b><small>${s.decoy ? '囮（中身はでたらめ）' : `価値 ${s.value}`}</small></div>${
    s.decoy ? '' : s.encrypted ? '<small>暗号化済み</small>' : btn('h-encrypt', s.id, `暗号化（${encryptSeconds(h.defense)}秒）`, busy)}</li>`);
  const log = h.log.slice(-18).reverse().map((l) => `<li>${esc(l)}</li>`).join('');
  return `<div class="deck defend">${win('対策', `<div class="row">${tools}</div>`, 'area-tools')}
    ${win('受信トレイ', rows([...h.mails].reverse().map((m) => mail(h, m)), 'メールはありません。'), 'area-mail')}
    ${win('タスク マネージャー', rows(procsOf(h).map((p) => proc(h, p)), ''), 'area-procs')}
    ${win('ネットワーク接続', rows(links(h), h.online ? '接続はありません。' : '切断中です。'), 'area-net')}
    ${win('イベント ビューアー', `<ol class="log">${log}</ol>`, 'area-log')}
    ${win('自動起動とアカウント', persistence(h), 'area-auto')}
    ${win('守るファイル', rows(secrets, ''), 'area-files')}</div>`;
}
