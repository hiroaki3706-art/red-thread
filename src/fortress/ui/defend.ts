// 緊急対応の画面と、ランク戦の守りを組む画面。
import { ACTIONS, type Action } from '../game/battle';
import { CONTROLS, CONTROL_IDS, HOSTS, REAL_HOSTS, type ControlId, type HostId } from '../game/content';
import { MAX_TURNS, RESPONSES, RESPONSE_IDS, type Grade, type Incident } from '../game/incident';
import { RANKED_BUDGET, RANKED_TOOLS, layoutPoints, stepOf } from '../game/ranked';
import { INCIDENT_PER_DAY, INCIDENT_REWARDS, type Player } from '../game/rules';
import { solve } from '../game/solver';
import { WORLDS, worldOf } from '../game/world';
import { icon } from './art';
import { btn, esc } from './panels';

export function briefingHtml(p: Player): string {
  return `<p>あなたの会社が、いままさに狙われます。<b>監視ログを読んで、顧客の情報が持ち出される前に食い止めてください。</b></p>
    <ol class="steps"><li>ログの <code>host=</code> や <code>DST=</code> から、狙われている機器を見つける</li><li>図でその機器を選び、調査・駆除・パッチ・隔離などを打つ</li><li>顧客情報の機器が持ち出されたら失敗。${MAX_TURNS}手しのげば成功</li></ol>
    <p class="note">手を打つと、その分「業務影響」が増えます。影響が小さいまま守り切るとS評価です。重要な機器を抜くだけのように業務を大きく止めると、守り切ってもBどまりです。守りの監視レベルが高いほど、ログが詳しく出ます。速さは設定で変えられます。</p>
    <p class="note">報酬は1日${INCIDENT_PER_DAY}回まで(今日 ${p.daily.incidents}回)。S評価で資金${INCIDENT_REWARDS.S.coins}。実際の守りや資金は減りません。</p>
    ${btn('incident-start', '', '▶ 対応を始める', 'class="primary big"')}${btn('home', '', '← ホームへ', 'class="big"')}`;
}

export function incidentHtml(i: Incident, selected: HostId, cooling: boolean): string {
  const host = i.battle.world.hosts[selected];
  const state = i.battle.isolated.includes(selected) ? '隔離中' : i.known[selected] === undefined ? '未確認' : i.known[selected] ? '乗っ取られている' : '異常なし';
  const buttons = RESPONSE_IDS.map((id) => {
    const spec = RESPONSES[id];
    const off = cooling || Boolean(i.over) || (id === 'block' ? !i.blocks : i.battle.isolated.includes(selected));
    return btn('respond', id, `<b>${spec.name}${id === 'block' ? ` (残り${i.blocks})` : ''}</b><small>${spec.role}${spec.impact ? ` ・ 影響 +${spec.impact}` : ''}</small>`, `class="op" ${off ? 'disabled' : ''}`);
  }).join('');
  return `<div class="status"><span>経過 <b>${i.turn}/${MAX_TURNS}</b></span><span>業務影響 <b>${i.impact}</b></span></div>
    <div class="meter hot"><span>攻撃の継続時間</span><b>${Math.round((i.turn / MAX_TURNS) * 100)}%</b><i style="width:${(i.turn / MAX_TURNS) * 100}%"></i></div>
    <h2 class="row-line">${icon(selected)}${host.name}</h2><p class="mono">${host.domain} / ${host.ip} ・ <b>${state}</b></p>
    <div class="ops">${buttons}</div>${btn('home', '', '対応を中止する', 'class="danger"')}`;
}

const VERDICT: Record<Grade, [string, string]> = {
  S: ['完全に防御しました', '業務を止めずに、侵入者を締め出しました。'],
  A: ['防御に成功しました', '情報は守れました。次はもっと少ない手数で。'],
  B: ['一部の情報が持ち出されました', '社内文書は漏れましたが、一番大事な情報は守りました。'],
  C: ['情報が持ち出されました', '顧客の情報が外部へ送られました。ログの host= を早めに追いましょう。'],
};

const HALTED: [string, string] = ['情報は守りましたが、業務が止まりました', '回線を抜きすぎです。狙われている機器をログで絞り、駆除やパッチで済ませましょう。'];

export function incidentResultHtml(grade: Grade, impact: number, leaked: boolean, reward: string): string {
  const [title, text] = grade === 'B' && !leaked ? HALTED : VERDICT[grade];
  const note = grade === 'C' ? `<pre class="ransom">!!! YOUR DATA HAS BEEN TAKEN !!!
customer_db.dump ........ 48,210 records
contact: (この画面はゲーム内の演出です)</pre>` : '';
  return `<div class="overlay ${grade === 'C' ? 'breach' : ''}"><div class="dialog" role="dialog"><h2>${title}</h2><p class="grade g${grade}">${grade}</p>${note}
    <p>${text}</p><p>業務影響 ${impact}</p><p class="note">${reward}</p>
    <div class="row">${btn('incident', '', 'もう一度', 'class="primary"')}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

/** その経路の各段を止める対策。ゼロデイを含まない経路なので、どれかを塞げば道が切れる */
function remedies(path: Action[], name: (h: HostId) => string): string {
  const found = path.flatMap((a) => {
    switch (a.type) {
      case 'phish': return ['メール対策'];
      case 'sqli': return ['WAF'];
      case 'privesc': return ['端末監視(EDR)'];
      case 'exploit': return [`${name(a.host)}の穴をふさぐ`];
      case 'crack': return [`${name(a.host)}の強いパスワード`];
      case 'login': return ['多要素認証'];
      default: return [];
    }
  });
  return [...new Set(found)].join(' / ') || 'ファイアウォールか多要素認証';
}

const cache = new Map<string, string>();

/** 守りの弱点: ゼロデイなしの攻撃者が通れる、いちばん静かな経路。同じ守りは計算し直さない */
function weakness(p: Player): string {
  const key = JSON.stringify(p.layout);
  const found = cache.get(key) ?? findWeakness(p);
  cache.set(key, found);
  return found;
}

function findWeakness(p: Player): string {
  return WORLDS.map((w, seed) => {
    const path: Action[] = solve(p.layout, RANKED_TOOLS, 0, seed).filter((a) => a.type !== 'scan');
    const hosts = worldOf(seed).hosts;
    const reached = path.some((a) => a.type === 'exfil' || a.type === 'sqli');
    return `<li class="${reached ? 'bad' : 'ok'}"><b>${w.kind}型の相手には: ${reached ? '情報を抜かれます' : '情報は守れます'}</b>${
      reached ? `<br><small>${path.map((a) => `${hosts[a.host].name}で${ACTIONS[a.type].name}`).join(' → ')}</small><br><small class="hl">どれか1つを塞ぐ: ${remedies(path, (h) => hosts[h].name)}</small>` : ''}</li>`;
  }).join('');
}

const EFFECT: Record<ControlId, string[]> = {
  firewall: ['何も止めない', 'Web・メールへのSSH総当たりを止める', '＋社員PC→管理者PCを止める', '＋ファイルサーバー→DBを止める'],
  mfa: ['なし', 'VPNは盗んだパスワードで入れない', '＋管理者PCも', '＋ファイルサーバーとDBも'],
  ids: ['なし', '通信の攻撃の追跡が25%速い', '50%速い', '75%速い'],
  edr: ['素通し', '', '権限昇格を止める'],
  waf: ['素通し', '', 'SQLインジェクションを止める'],
  mailfilter: ['素通し', '', '偽メールを止める'],
  dlp: ['なし', '持ち出しが目立つ(追跡増)', 'さらに目立つ', '非常に目立つ'],
  backup: ['', '', '', ''],
  honeypot: ['なし', 'おとりに触れると追跡+20', '追跡+35', '追跡+50'],
};

export function layoutHtml(p: Player): string {
  const left = RANKED_BUDGET - layoutPoints(p.layout);
  const toggle = (key: string, on: boolean) => btn('layout', `${key}:${on ? -1 : 1}`, on ? '✓ 防ぐ' : '2pt で防ぐ', `class="toggle ${on ? 'primary' : ''}" ${!on && left < 2 ? 'disabled' : ''}`);
  const stepper = (key: string, v: number) =>
    `<div class="stepper">${btn('layout', `${key}:-1`, '−', v ? '' : 'disabled')}<b>Lv${v}</b>${btn('layout', `${key}:1`, '＋', v >= 3 || left < 1 ? 'disabled' : '')}</div>`;
  const row = (name: string, text: string, control: string) => `<li class="slim"><div><b>${name}</b><br><small>${esc(text)}</small></div>${control}</li>`;
  const controls = CONTROL_IDS.filter((c) => c !== 'backup').map((c) => {
    const key = `controls:${c}`;
    const v = p.layout.controls[c];
    return row(CONTROLS[c].name, v ? EFFECT[c][v] : CONTROLS[c].role, stepOf(key) === 2 ? toggle(key, v >= 2) : stepper(key, v));
  }).join('');
  const hosts = REAL_HOSTS.map((h) => `<li class="head">${icon(h, 22)}<b>${HOSTS[h].name}</b></li>
    ${row('脆弱性の穴をふさぐ', '修正パッチ: 脆弱性を突く攻撃を止める', toggle(`patch:${h}`, p.layout.patch[h] >= 2))}
    ${row('強いパスワード', 'パスワード解析を止める', toggle(`password:${h}`, p.layout.password[h] >= 2))}`).join('');
  return `<p class="budget">残り <b>${left}</b> / ${RANKED_BUDGET} pt</p>
    <h3>この守りの弱点</h3><ul class="weak">${weakness(p)}</ul>
    <details open><summary>全体の対策</summary><ul class="list">${controls}</ul></details>
    <details><summary>機器ごとの対策</summary><ul class="list">${hosts}</ul></details>
    ${btn('ranked', '', '← ランク戦の受付へ')}`;
}
