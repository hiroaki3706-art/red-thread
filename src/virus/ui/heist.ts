// 攻防戦の画面全体：上の状況表示、説明、通知、結果。
import { formatTime } from '../online/match';
import { UPGRADES } from '../base/profile';
import { DURATION, WIN_DAMAGE, damageOf, lootOf, type DefenseId, type Side } from '../heist/engine';
import { rankName } from '../heist/ranks';
import { LESSONS } from '../heist/tutorial';
import { attackerHtml } from './heist-attacker';
import { TASK_NAMES, type HeistView } from './heist-common';
import { defenderHtml } from './heist-defender';
import { btn, esc } from './html';

export type { HeistView } from './heist-common';

const ALERT_SECONDS = 7;
/** スマホでは画面が長いので、[ウィンドウ名, ボタンの表示] で飛べるようにする */
const JUMPS: Record<Side, [string, string][]> = {
  attacker: [['侵入', '侵入'], ['操作', '操作'], ['標的のファイル', 'ファイル'], ['攻撃コンソール', '記録']],
  defender: [['対策', '対策'], ['受信トレイ', 'メール'], ['タスク マネージャー', 'タスク'], ['ネットワーク接続', '通信'], ['自動起動とアカウント', '起動'], ['守るファイル', 'ファイル'], ['イベント ビューアー', 'ログ']],
};

function status(v: HeistView): string {
  const h = v.state;
  if (v.side === 'defender') {
    // 何を盗まれたかは、守る側には終わるまで分からない
    return `<div class="secret-meter">情報の漏えい：<b>調査中</b>（終了後に判明） ／ 業務の損害 <b>${Math.round(h.penalty)}</b></div>`;
  }
  const loot = lootOf(h);
  return `<div class="race"><span>持ち出し</span><div class="meter"><progress max="100" value="${loot}" aria-label="持ち出した価値"></progress><i style="left:${WIN_DAMAGE}%" title="勝敗ライン"></i></div><span><b>${loot}</b> / ライン${WIN_DAMAGE}</span></div>`;
}

/** 守る側に、次に強化するとよい対策を1つ挙げる */
function tip(v: HeistView): string {
  const h = v.state;
  if (v.side !== 'defender' || damageOf(h) < 1) return '';
  const log = h.attackLog.join('\n');
  const id: DefenseId = log.includes('rdp') ? 'auth' : log.includes('mailer') ? 'filter' : 'antivirus';
  return `<p class="hint">次の対策：マイPCの「${UPGRADES[id].icon} ${UPGRADES[id].name}」を強化すると防ぎやすく、気づきやすくなります。</p>`;
}

function result(v: HeistView): string {
  const h = v.state;
  const won = h.winner === v.side;
  const list = h.secrets.map((s) => {
    const share = Math.round((s.sent / s.size) * 100);
    const text = s.decoy ? (s.sent ? '囮をつかんだ（価値なし）' : '囮') : s.sent >= s.size ? '盗まれた' : s.sent > 0 ? `${share}% 流出` : '無事';
    return `<li>${esc(s.name)}：${text}</li>`;
  }).join('');
  const again = v.cpu || v.host ? btn('h-again', '', '役を交代してもう1戦', 'class="primary"') : '<p>部屋を作った人が次の試合を始めるのを待っています…</p>';
  return `<div class="overlay"><div class="dialog result" role="dialog"><h2>${won ? '🏆 あなたの勝ち' : '💀 あなたの負け'}</h2>
    <p class="score">被害 <b>${damageOf(h)}</b>（${WIN_DAMAGE}以上で攻撃側の勝ち） ／ 業務の損害 ${Math.round(h.penalty)}</p>
    <div class="explain"><ul>${list}</ul></div>
    <details ${v.side === 'defender' ? 'open' : ''}><summary>攻撃側がしていたこと</summary><pre class="cmd">${esc(h.attackLog.slice(-14).join('\n'))}</pre></details>
    ${tip(v)}${v.gain ? `<p>${esc(v.gain)}</p>` : ''}
    <div class="row center">${again}${v.cpu ? btn('base', '', '💻 守りを強化') : ''}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

function briefing(v: HeistView): string {
  const attacker = v.side === 'attacker';
  const points = attacker
    ? ['侵入して偵察し、価値の高いファイルを持ち出す', '派手に動くほど気づかれやすい。静かに、痕跡を消しながら', '守る側は囮を混ぜてくることがある']
    : ['攻撃は<b>知らせてくれません</b>。メール・プロセス・通信を「調べる」で見分ける', '正規のものを消すと業務の損害になる。疑わしきは調べてから', '暗号化と囮で、入られても盗ませない'];
  const waiting = v.ready ? '<p>相手の準備を待っています…</p>' : btn('h-ready', '', '始める', 'class="primary"');
  return `<div class="overlay"><div class="dialog briefing" role="dialog">
    <h2>${attacker ? '😈 あなたは攻撃側' : '🛡 あなたは防御側'}</h2>
    <p class="versus">相手：${v.cpu ? 'CPU ' : ''}${rankName(v.rivalPoints)}</p>
    <p>3分後の<b>被害が${WIN_DAMAGE}以上なら攻撃側、未満なら防御側</b>の勝ちです。</p>
    <ul>${points.map((t) => `<li>${t}</li>`).join('')}</ul>
    <div class="row center">${waiting}${btn('tutorial', v.side, '🎓 やり方を練習する')}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

function toasts(v: HeistView): string {
  const h = v.state;
  const list = h.alerts.filter((a) => a.side === v.side && h.time - a.time < ALERT_SECONDS).slice(-3)
    .map((a) => `<button type="button" class="toast level-${a.level} ${h.time - a.time < 1 ? 'new' : ''}" data-act="h-jump" data-id="${a.win}">
      <small>${v.side === 'attacker' ? '攻撃コンソール' : '通知'}</small><b>${esc(a.title)}</b><span>${esc(a.text)}</span></button>`).join('');
  return `<div class="toasts" role="status">${list}</div>`;
}

/** 練習の案内。対戦では何も教えない */
function coach(v: HeistView): string {
  if (v.lesson === null) return '';
  const lessons = LESSONS[v.side];
  const current = lessons[v.lesson];
  if (!current) {
    return `<div class="coach"><b>🎓 練習完了！</b><span>${v.side === 'attacker' ? '対戦では、守る側が邪魔をしてきます。' : '対戦では、どれが怪しいかを自分で見分けます。'}</span>
      <div class="row">${btn('cpu', v.side, '⚔️ ランク戦へ', 'class="primary"')}${btn('tutorial', v.side === 'attacker' ? 'defender' : 'attacker', v.side === 'attacker' ? '🛡 守りも練習する' : '😈 攻撃も練習する')}</div></div>`;
  }
  return `<div class="coach"><b>🎓 ${current.title}（全${lessons.length}段階）</b><span>${current.text}</span></div>`;
}

export function heistHtml(v: HeistView): string {
  const h = v.state;
  const training = v.lesson !== null;
  const task = h.tasks[v.side];
  const focus = training ? LESSONS[v.side][v.lesson as number]?.win : undefined;
  let body = v.side === 'attacker' ? attackerHtml(v) : defenderHtml(v);
  if (focus) body = body.replace(`data-win="${focus}"`, `data-win="${focus}" data-focus`);
  const started = training || (v.ready && (h.time > 0 || v.rivalReady));
  const overlay = h.winner ? result(v) : started ? toasts(v) : briefing(v);
  return `<div class="heist ${v.side}">
    <div class="online battle">
      <div class="hud"><div class="clockline">${training ? '🎓 練習' : `⏱ <b>${formatTime((DURATION - h.time) * 1000)}</b>`} ${v.side === 'attacker' ? '😈 攻撃側' : '🛡 防御側'}${training ? '' : ` <small>vs ${v.cpu ? 'CPU ' : ''}${rankName(v.rivalPoints)}</small>`}</div>
        ${status(v)}${btn('home', '', 'やめる')}</div>
      <p class="working">${task ? `⏳ ${TASK_NAMES[task.name]}中…あと${task.left}秒` : '&nbsp;'}<span class="error" role="alert">${esc(v.lost || v.error)}</span></p>
      ${coach(v)}
      <nav class="jumps" aria-label="ウィンドウへ移動">${JUMPS[v.side].map(([title, label]) => btn('h-jump', title, label)).join('')}</nav></div>
    ${body}</div>${overlay}`;
}
