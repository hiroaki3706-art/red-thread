// 緊急対応の画面と、ランク戦の守りを組む画面。
import { ACTIONS, type Action } from '../game/battle';
import { CONTROLS, CONTROL_IDS, HOSTS, REAL_HOSTS, type ControlId, type HostId } from '../game/content';
import { MAX_DOWNTIME, MAX_TURNS, RESPONSES, RESPONSE_IDS, advise, downtimeOf, reportLine, type Grade, type Incident } from '../game/incident';
import { RANKED_BUDGET, RANKED_TOOLS, layoutPoints, stepOf } from '../game/ranked';
import { INCIDENT_PER_DAY, INCIDENT_REWARDS, type Player } from '../game/rules';
import { solve } from '../game/solver';
import { WORLDS, worldOf } from '../game/world';
import { icon } from './art';
import { btn, esc } from './panels';

export function briefingHtml(p: Player): string {
  return `<p>あなたの会社が狙われます。<b>情報を持ち出される前に食い止めてください。</b></p>
    <ol class="steps"><li><b>見つける</b>: 図で点滅している機器が、いま通信が来ている場所</li><li><b>調べる</b>: 「調査する」で乗っ取られたか確認</li><li><b>止める</b>: パッチで入口をふさぎ、駆除で追い出す。${MAX_TURNS}手しのげば成功</li><li><b>戻す</b>: 隔離は確実だが、抜いている間は損害が増える。直したら回線を戻す</li></ol>
    ${btn('incident-start', 'practice', '▶ 練習する(手を打つまで相手は待つ)', 'class="primary big"')}${btn('incident-start', 'live', '本番(時間とともに攻撃が進む)', 'class="big"')}
    <p class="note">はじめは練習がおすすめです。画面に「先輩の助言」が出ます。どちらも報酬は同じで、1日${INCIDENT_PER_DAY}回まで(今日 ${p.daily.incidents}回)。S評価で資金${INCIDENT_REWARDS.S.coins}。実際の守りや資金は減りません。</p>
    <details><summary>評価の付け方</summary><p>手を打つと「業務影響」が増えます。隔離せず影響が小さいまま守り切るとS。隔離している間は「停止の損害」が毎手増え、長いと守り切ってもB、${MAX_DOWNTIME}に達すると失敗です。守りの監視レベルが高いほど、ログが詳しく出ます。</p></details>
    ${btn('home', '', '← ホームへ', 'class="big"')}`;
}

export interface IncidentView { incident: Incident; selected: HostId; cooling: boolean; practice: boolean; showAdvice: boolean; goal: string }

export function incidentHtml(v: IncidentView): string {
  const { incident: i, selected } = v;
  const host = i.battle.world.hosts[selected];
  const state = i.battle.isolated.includes(selected) ? '隔離中' : i.known[selected] === undefined ? '未確認' : i.known[selected] ? '乗っ取られている' : '異常なし';
  const advice = advise(i);
  const suggested = v.showAdvice && !i.over && advice.host === selected ? advice.id : '';
  const buttons = RESPONSE_IDS.map((id) => {
    const spec = RESPONSES[id];
    const isolated = i.battle.isolated.includes(selected);
    // 隔離中の機器は、直して戻すことだけできる
    const unusable = id === 'block' ? !i.blocks : id === 'restore' ? !isolated : isolated && !['patch', 'reset'].includes(id);
    const off = v.cooling || Boolean(i.over) || unusable;
    const extra = id === 'isolate' ? ` ・ 抜いている間は毎手 +${downtimeOf(selected)}` : '';
    return btn('respond', id, `<b>${spec.name}${id === 'block' ? ` (残り${i.blocks})` : ''}</b><small>${spec.role}${spec.impact ? ` ・ 影響 +${spec.impact}` : ''}${extra}</small>`, `class="op ${suggested === id || (v.showAdvice && advice.id === id && id === 'block') ? 'guide' : ''}" ${off ? 'disabled' : ''}`);
  }).join('');
  const action = advice.id === 'wait' ? '様子を見る' : `${advice.id === 'block' ? '' : `${i.battle.world.hosts[advice.host].name}を`}${RESPONSES[advice.id].name}`;
  const coach = !v.showAdvice ? btn('advice', '', '先輩に助言を求める') : `<div class="coach lesson"><b>先輩の助言: ${action}</b><br>${advice.reason}${
    advice.id === 'wait' || i.over ? '' : `<br>${btn('advised', `${advice.id}:${advice.host}`, 'この手を打つ', `class="primary" ${v.cooling ? 'disabled' : ''}`)}`}</div>`;
  return `${v.goal ? `<p class="case">目標: ${v.goal}</p>` : ''}<div class="status"><span>経過 <b>${i.turn}/${MAX_TURNS}</b></span><span>業務影響 <b>${i.impact}</b></span><span>${v.practice ? '練習' : '本番'}</span></div>
    ${i.downtime ? `<div class="meter hot"><span>停止の損害(${MAX_DOWNTIME}で失敗)</span><b>${i.downtime}</b><i style="width:${Math.min(100, (i.downtime / MAX_DOWNTIME) * 100)}%"></i></div>` : ''}
    <div class="meter hot"><span>攻撃の継続時間</span><b>${Math.round((i.turn / MAX_TURNS) * 100)}%</b><i style="width:${(i.turn / MAX_TURNS) * 100}%"></i></div>
    ${coach}<h2 class="row-line">${icon(selected)}${host.name}</h2><p class="mono">${host.domain} / ${host.ip} ・ <b>${state}</b></p>
    <div class="ops">${buttons}</div>${v.practice ? btn('incident-wait', '', '何もせず次へ(様子を見る)', v.cooling ? 'disabled' : '') : ''}${btn('home', '', '対応を中止する', 'class="danger"')}`;
}

/** 終了後の報告書: 相手が実際にした手順と、止め方 */
export const reportHtml = (i: Incident) => (i.history.length ? `<details class="report"><summary>インシデント報告書(相手の手順と止め方)</summary><ol>${
  i.history.map((step) => `<li>${esc(reportLine(i, step))}</li>`).join('')}</ol></details>` : '');

const VERDICT: Record<Grade, [string, string]> = {
  S: ['完全に防御しました', '業務を止めずに、侵入者を締め出しました。'],
  A: ['防御に成功しました', '情報は守れました。次はもっと少ない手数で。'],
  B: ['一部の情報が持ち出されました', '一部の情報は漏れましたが、一番大事な情報は守りました。'],
  C: ['情報が持ち出されました', '顧客の情報が外部へ送られました。ログの host= を早めに追いましょう。'],
};

const HALTED: [string, string] = ['情報は守りましたが、業務が止まりました', '回線を抜いていた時間が長すぎます。隔離した機器は、直したらすぐ戻しましょう。'];
const DOWN: [string, string] = ['業務が持ちませんでした', '回線を抜いたままで仕事が止まりました。隔離した機器は、パッチとパスワードを直して戻しましょう。'];

export function incidentResultHtml(incident: Incident, grade: Grade, reward: string): string {
  const { impact } = incident;
  const leaked = incident.battle.taken.length > 0;
  const down = incident.downtime >= MAX_DOWNTIME;
  const [title, text] = down ? DOWN : grade === 'B' && !leaked ? HALTED : VERDICT[grade];
  const note = grade === 'C' && !down ? `<pre class="ransom">!!! YOUR DATA HAS BEEN TAKEN !!!
customer_db.dump ........ 48,210 records
contact: (この画面はゲーム内の演出です)</pre>` : '';
  return `<div class="overlay ${grade === 'C' ? 'breach' : ''}"><div class="dialog" role="dialog"><h2>${title}</h2><p class="grade g${grade}">${grade}</p>${note}
    <p>${text}</p><p>業務影響 ${impact}</p><p class="note">${reward}</p>${reportHtml(incident)}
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
