// 右側の操作パネルと、重ねて出す画面の中身。
import { levelOf } from '../game/progress';
import { conditionOf } from '../game/world';
import { ACTIONS, ACTION_IDS, REACT_AT, act, blocked, isOver, noiseOf, resultOf, type Action, type ActionId, type Battle, type Result } from '../game/battle';
import { leakOf, profileOf, serviceOf, type Puzzle } from '../game/puzzle';
import { divisionOf } from '../game/ranked';
import { CONTROLS, CONTROL_IDS, HOSTS, TOOLS, TOOL_IDS, type HostId } from '../game/content';
import { LEAGUES, leagueOf } from '../game/league';
import { defenseCost, points, toolCost, type Outcome, type Player, type Target } from '../game/rules';
import type { DefenseRecord, Rank } from '../net/backend';
import { RULES, STAGES } from '../game/operation';
import type { StageView } from './operation';
import { badge, icon, logo, stars } from './art';
import { CHOICES, type Settings } from './settings';

export const TITLE = 'ZERO DAY OPS';
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const btn = (act: string, id: string | number, label: string, extra = '') =>
  `<button type="button" data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
const primary = 'class="primary"';
const off = (disabled: boolean, other = '') => (disabled ? 'disabled' : other);
const back = () => btn('home', '', '← ホームへ');
const leagueBadge = (trophies: number, size?: number) => {
  const league = leagueOf(trophies);
  return badge(league.color, LEAGUES.findIndex((l) => l.name === league.name), size);
};
const meter = (value: number, label: string) =>
  `<div class="meter ${value >= 70 ? 'hot' : value >= 40 ? 'warm' : ''}"><span>${label}</span><b>${value}%</b><i style="width:${value}%"></i></div>`;
const level = (n: number) => `<span class="lv">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export function topHtml(p: Player | null, online: boolean): string {
  const brand = `<b class="logo">${logo}${TITLE}</b>`;
  if (!p) return brand;
  return `${brand}<span class="chip">${online ? '● オンライン' : '○ オフライン(CPU戦)'}</span><span class="chip">${leagueBadge(p.trophies)}${esc(p.name)}</span>
    <span class="chip">Lv <b>${levelOf(p.xp)}</b></span><span class="chip">ランク <b>${divisionOf(p.rating).name} ${p.rating}</b></span><span class="chip">評価 <b>${p.trophies}</b></span><span class="chip">資金 <b>${p.coins}</b></span>${btn('home', '', 'ホーム')}${btn('help', '', '遊び方')}`;
}

export function defenseHtml(p: Player, selected: HostId | ''): string {
  const d = p.defense;
  const buy = (command: string, lv: number) => {
    const cost = defenseCost(lv);
    return cost === null ? '<small>最大</small>' : btn('buy', command, `強化 ${cost}`, off(p.coins < cost, primary));
  };
  if (selected && selected !== 'decoy') {
    const h = HOSTS[selected];
    const stat = (key: 'patch' | 'password', name: string, text: string) =>
      `<li><div><b>${name}</b> ${level(d[key][selected])}<br><small>${text}</small></div>${buy(`harden:${selected}:${key}`, d[key][selected])}</li>`;
    return `<h2 class="row-line">${icon(selected)}${h.name}</h2><p class="mono">${h.domain} / ${h.ip} / ${h.os}</p><p>${h.role}</p>
      <ul class="list">${stat('patch', '修正パッチ', '同じLv以下の脆弱性攻撃を防ぐ')}${stat('password', 'パスワード強度', '同じLv以下の解析を防ぐ')}</ul>
      <div class="grid2">${btn('unselect', '', '全体の対策へ')}${back()}</div>`;
  }
  const items = CONTROL_IDS.map((id) => {
    const c = CONTROLS[id];
    const lv = d.controls[id];
    return `<li><div><b>${c.name}</b> ${level(lv)}<br><small>${c.role}</small><br><small class="hl">${lv < 3 ? `次: ${c.levels[lv]}` : c.levels[2]}</small></div>${buy(`control:${id}`, lv)}</li>`;
  }).join('');
  return `<h2>全体のセキュリティ対策</h2><p class="note">通常戦で使う守りです。図の機器を選ぶと、パッチとパスワードを個別に強化できます。</p><ul class="list">${items}</ul>${back()}`;
}

export function toolsHtml(p: Player): string {
  const items = TOOL_IDS.map((id) => {
    const lv = p.tools[id];
    const cost = toolCost(lv);
    return `<li><div><b>${TOOLS[id].name}</b> ${level(lv)}<br><small>${TOOLS[id].role}</small></div>
      ${cost === null ? '<small>最大</small>' : btn('buy', `tool:${id}`, `強化 ${cost}`, off(p.coins < cost, primary))}</li>`;
  }).join('');
  return `<p class="note">通常戦で使います。守りのLvより高いツールだけが通用します。</p><ul class="list">${items}</ul>${back()}`;
}

export function targetsHtml(targets: Target[]): string {
  const ranked = targets[0]?.mode === 'ranked';
  const hardness = (t: Target) => ['低い', 'やや低い', '普通', '高い', '非常に高い'][Math.min(4, Math.floor(points(t.defense) / 10))];
  const items = targets.map((t) => `<li>${ranked ? '' : leagueBadge(t.trophies, 30)}<div><b>${esc(t.name)}</b>${t.cpu ? ' <small class="tag">CPU</small>' : ''}<br>
    <small>${ranked ? `${divisionOf(t.rating).name} ${t.rating}` : `評価 ${t.trophies} / 防御 ${hardness(t)} / 報酬 最大 ${t.loot}`}</small></div>${btn('raid', t.id, '侵入', primary)}</li>`).join('');
  return `<p class="note">${ranked ? '道具は全員Lv2。格上に勝つほどレートが大きく上がります。' : '防御が高い相手ほど、得られる評価が大きくなります。'}</p><ul class="list">${items}</ul>
    <div class="grid2">${btn(ranked ? 'ranked-find' : 'targets', '', '別の相手')}${btn(ranked ? 'ranked' : 'home', '', '← 戻る')}</div>`;
}

/** 使うものを選ぶ画面。手がかりを読んで答える */
export function choiceHtml(title: string, puzzle: Puzzle): string {
  return dialog(`<h2>${title}</h2><div class="clues">${puzzle.clues.map((c) => `<p>${esc(c)}</p>`).join('')}</div><p>${puzzle.question}</p>
    <div class="choices">${puzzle.options.map((o, i) => btn('choose', i, `<span>${i + 1}</span>${esc(o)}`)).join('')}</div>${btn('close', '', 'やめる')}`, 'wide');
}

export interface Deck {
  battle: Battle;
  selected: HostId;
  /** 端末に表示中で、次の操作を待たせる */
  typing: boolean;
  hints: boolean;
  /** 練習中の指示。指示があるときは、その操作だけを目立たせる */
  lesson: { text: string; type: ActionId; host: HostId; step: string } | null;
  /** ストーリーの目標 */
  goal: string;
  /** 通常戦で、全部奪った時の資金。それ以外は null */
  stake: number | null;
  /** 今週の標的に挑戦中なら、いま切断した場合の点と自己ベスト */
  challenge: { score: number; best: number } | null;
  /** 連続潜入の社にいる時の状況 */
  operation: StageView | null;
}

const operationHtml = (o: StageView) => `<p class="pot">${o.stage + 1}/${STAGES}社目 ・ 持ち出し中 <b>${o.unbanked}</b> ・ この社 <b>+${o.now}</b></p>
  <p class="stake"><b>${RULES[o.rule].name}</b> ${o.left === null ? RULES[o.rule].text : `残り <b>${o.left}</b> 手`}</p>`;

/** 次に相手がしてくることと、いま賭かっているもの */
function threat(b: Battle, stake: number | null): string {
  const have = resultOf(b).looted;
  const carry = stake === null || !have ? '' : `持ち帰れる資金 <b>${Math.round(stake * have)}</b>(追跡されると全部失う)`;
  const next = !b.reacts ? '' : b.reactions === 0 ? `追跡度${REACT_AT.password}で相手がパスワードを変える` : b.reactions === 1 ? `追跡度${REACT_AT.isolate}で相手が回線を抜く` : '相手は回線を抜いた。次は接続を切られる';
  return carry || next ? `<p class="stake">${[carry, next].filter(Boolean).join('<br>')}</p>` : '';
}

function hint(b: Battle): string {
  if (!b.scanned.length) return '外から届くのは web / mail / vpn。まず機器を選んでポートスキャン。社員PCの公開情報も手がかりになります';
  if (!Object.values(b.access).some(Boolean)) return '脆弱性診断で弱点を調べるか、社員PCに偽メールを送ってみよう';
  if (!b.taken.length) return '権限昇格で管理者になり、認証情報を集めて奥の機器へ';
  return '追跡度が高くなる前に「切断して終了」すると星が増える';
}

/** その機器について、これまでに分かったこと */
function intel(b: Battle, host: HostId): string {
  const rows: string[] = [];
  if (b.scanned.includes(host)) rows.push(`稼働: ${serviceOf(b.seed, host)}`, `漏えい例: ${leakOf(b.seed, host)}`);
  if (b.osint) {
    const p = profileOf(b.seed, host);
    rows.push(`担当 ${p.name}: ペット ${p.pet} / 趣味 ${p.hobby} / 入社 ${p.joined} / 誕生日 ${p.birthday}`);
  }
  return rows.length ? `<div class="intel">${rows.map((r) => `<p>${esc(r)}</p>`).join('')}</div>` : '';
}

export function raidHtml(d: Deck): string {
  const b = d.battle;
  const r = resultOf(b);
  const h = b.world.hosts[d.selected];
  const usable: ActionId[] = ACTION_IDS.filter((type) => {
    if (type === 'osint' || type === 'phish') return d.selected === 'pc';
    if (type === 'sqli') return d.selected === 'web';
    if (type === 'exfil') return d.selected === 'file' || d.selected === 'db';
    return true;
  });
  const buttons = usable.map((type) => {
    const reason = blocked(b, { type, host: d.selected });
    if (reason && !['exfil', 'sqli', 'phish', 'scan', 'osint'].includes(type) && !b.alerted.includes(`${type}:${d.selected}`)) return '';
    const noise = type === 'clearlog' ? '追跡 −18' : `追跡 +${noiseOf(b, { type, host: d.selected })}`;
    // 失敗するかは診断するまで分からないので、診断前は基本の目安だけを出す
    const shown = b.diagnosed.includes(d.selected) || type === 'clearlog' ? noise : `追跡 +${ACTIONS[type].noise}〜`;
    return btn('op', type, `<b>${ACTIONS[type].name}</b><small>${reason || `${ACTIONS[type].role} ・ ${shown}`}</small>`, `class="op ${type} ${d.lesson?.type === type && d.lesson.host === d.selected ? 'guide' : ''}" ${off(Boolean(reason) || d.typing || isOver(b))}`);
  }).join('');
  const condition = conditionOf(b.seed);
  return `${d.operation ? operationHtml(d.operation) : ''}${d.goal ? `<p class="coach"><b>目標:</b> ${d.goal}</p>` : ''}${d.challenge ? `<p class="stake">今切断すると <b>${d.challenge.score}</b> 点 ・ 自己ベスト ${d.challenge.best} 点</p>` : ''}<p class="case"><b>${esc(b.world.company)}</b>(${b.world.kind}) ・ <span title="${condition.text}">${condition.name}</span></p><div class="status">${stars(r.stars)}<span>奪取データ <b>${r.percent}%</b></span></div>${meter(b.trace, '追跡度(100で切断)')}${threat(b, d.stake)}
    <h2 class="row-line">${icon(d.selected)}${h.name}</h2><p class="mono">${h.domain} / ${h.ip}</p>${intel(b, d.selected)}
    ${d.lesson ? `<p class="coach lesson"><b>${d.lesson.step}</b> ${d.lesson.text}</p>` : d.hints ? `<p class="coach">${hint(b)}</p>` : ''}<div class="ops">${buttons || '<p class="note">この機器でできることはありません。</p>'}</div>
    ${btn('disconnect', '', b.count ? '切断して終了(戦果を確定)' : 'やめて戻る', 'class="danger"')}`;
}

export function replayHtml(record: DefenseRecord, b: Battle, done: boolean): string {
  return `<h2>${esc(record.attacker)} の侵入記録</h2><div class="status">${stars(resultOf(b).stars)}<span>奪われたデータ <b>${resultOf(b).percent}%</b></span></div>
    ${meter(b.trace, '監視の追跡度')}<p class="note">${done ? '再生が終わりました。通られた経路の守りを固めましょう。' : '監視ログを再生しています…'}</p>
    <div class="grid2">${btn('defense', '', '守りを直す', primary)}${btn('logs', '', '← ログ一覧')}</div>`;
}

export function logsHtml(list: DefenseRecord[], online: boolean): string {
  const items = list.map((d) => `<li><span class="dot ${d.outcome.result.stars ? 'bad' : 'ok'}"></span><div><b>${esc(d.attacker)}</b><br>
    <small>${new Date(d.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} / ${d.outcome.result.stars ? `突破(データ${d.outcome.result.percent}%・資金-${d.outcome.coins})` : '防御成功'} / 評価 ${d.outcome.trophies <= 0 ? '+' : ''}${-d.outcome.trophies}</small></div>${btn('replay', d.id, '再生')}</li>`).join('');
  return `${items ? `<ul class="list">${items}</ul>` : `<p class="note">まだ攻撃されていません。${online ? '他の人があなたを攻めると、ここに残ります。' : 'しばらくすると、CPUが攻めてきます。'}</p>`}${back()}`;
}

export function rankingHtml(list: Rank[], online: boolean): string {
  const rows = list.map((r) => `<li class="${r.me ? 'on' : ''}"><div><b>${r.place}位 ${esc(r.name)}</b><br><small>${divisionOf(r.rating).name}</small></div><b>${r.rating}</b></li>`).join('');
  return `<p class="note">今シーズンのランク戦の順位です。</p>${!online ? '<p class="note">全国ランキングと対人マッチングは、サーバーの公開後に使えるようになります。今はCPUの相手と、この端末の記録で遊べます。</p>'
    : rows ? `<ul class="list">${rows}</ul>` : '<p class="note">まだ順位がありません。ランク戦で最初の1位になりましょう。</p>'}${back()}`;
}

const dialog = (body: string, cls = '') => `<div class="overlay"><div class="dialog ${cls}" role="dialog" aria-modal="true">${body}</div></div>`;

export function settingsHtml(s: Settings, p: Player | null): string {
  const rows = Object.entries(CHOICES).map(([key, c]) => `<div class="setting"><span>${c.label}</span><div class="seg">${
    c.options.map(([value, label]) => btn('set', `${key}:${value}`, label, `aria-pressed="${s[key as keyof Settings] === value}"`)).join('')}</div></div>`).join('');
  return dialog(`<h2>設定</h2>${rows}
    <h3>アカウント</h3>
    <div class="setting"><span>表示名: ${esc(p?.name ?? '-')}</span>${btn('rename', '', '名前を引き直す')}</div>
    <div class="setting"><span>引き継ぎコード(他人に見せないでください)</span>${btn('export', '', 'コピーする')}</div>
    <div class="setting"><input id="code" placeholder="引き継ぎコードを貼り付け" aria-label="引き継ぎコード">${btn('import', '', '引き継ぐ')}</div>
    <div class="setting"><span>最初からやり直す</span>${btn('reset', '', 'データを消す', 'class="danger"')}</div>
    ${btn('close', '', '閉じる', 'class="primary big"')}`, 'wide');
}

export const confirmHtml = (title: string, text: string, act: string, label: string) =>
  dialog(`<h2>${title}</h2><p>${text}</p><div class="row">${btn(act, '', label, 'class="danger"')}${btn('close', '', 'やめる')}</div>`);

export const lessonDoneHtml = (rewarded: boolean) => dialog(`<h2>研修を修了しました</h2><p>データの持ち出しに成功しました。${rewarded ? '報酬の資金を支給しました。' : ''}<br>次は、自社の守りを固めるか、通常ハッキングで腕試しを。</p>
  <div class="row">${btn('home', '', 'ホームへ', primary)}${btn('defense', '', '守りを固める')}</div>`);

export function resultHtml(o: Outcome): string {
  const r = o.result;
  const tip = r.caught ? '追跡されて、戦利品を全部失いました。危なくなる前に「切断して終了」しましょう。' : r.stars ? '' : 'まず社内の機器に入ることを目指しましょう。偽メールと認証情報の収集が近道です。';
  return dialog(`<h2>${r.caught ? '追跡されました' : r.stars ? '侵入成功' : '侵入失敗'}</h2><p>${stars(r.stars)}</p>
    <p>奪取データ ${r.percent}% / 追跡度 ${r.trace}%</p><p>${o.mode === 'ranked' ? `レート ${o.rating >= 0 ? '+' : ''}${o.rating}` : `資金 +${o.coins} / 評価 ${o.trophies >= 0 ? '+' : ''}${o.trophies}`}</p>
    ${tip ? `<p class="note">${tip}</p>` : ''}${o.mode === 'ranked' && r.stars && o.rating < 0 ? '<p class="note">星が少ないと、侵入できてもレートは下がります。星2以上を狙いましょう。</p>' : ''}<div id="review"><p class="note">もっとうまい手順がなかったか、調べています…</p></div>
    <div class="row">${btn(o.mode === 'ranked' ? 'ranked-find' : 'targets', '', '次の相手', primary)}${btn('share', '', '結果をコピー')}${btn('home', '', 'ホームへ')}</div>`);
}

export const shareText = (o: Outcome, target: string) =>
  `${TITLE}: ${target} に侵入 ${'★'.repeat(o.result.stars)}${'☆'.repeat(3 - o.result.stars)} / 奪取${o.result.percent}% / 追跡度${o.result.trace}%${o.result.caught ? '(捕まった…)' : ''}`;

/** 同じ相手への、より良い手順(守りの中身を知っている場合) */
export function reviewHtml(b: Battle, path: Action[], mine: Result): string {
  const steps = path.map((a) => {
    const text = `${b.world.hosts[a.host].name}で${ACTIONS[a.type].name}`;
    act(b, { ...a });
    return text;
  });
  const best = resultOf(b);
  const better = best.stars > mine.stars || (best.stars === mine.stars && best.percent > mine.percent);
  if (!better) return '<p class="note">これ以上の手順は見つかりませんでした。お見事です。</p>';
  return `<details class="report" open><summary>もっとうまい手順がありました: ★${best.stars} / 奪取${best.percent}% / 追跡度${best.trace}%</summary><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
}

export const retryHtml = () => dialog(`<h2>結果を送れませんでした</h2><p>通信が途切れたようです。電波の良い場所で、もう一度送ってください。</p>
  <div class="row">${btn('resend', '', 'もう一度送る', primary)}${btn('home', '', 'ホームへ')}</div>`);

export const helpHtml = () => dialog(`<h2>${TITLE} へようこそ</h2>
  <ol><li><b>守る</b>: パッチ、パスワード、ファイアウォール、監視などで自社のネットワークを固めます。守りは自動で働きます。</li>
  <li><b>攻める</b>: 相手の機器をスキャンし、侵入、権限昇格、横移動をしてデータを持ち出します。監視に追跡され切る前に切断します。</li>
  <li><b>読み解く</b>: 脆弱性はバージョン、パスワードは漏えい例、偽メールは相手の事情から選びます。</li>
  <li><b>引き際</b>: 追跡度が100になると、集めたデータは全部失います。50でパスワードを変えられ、75で回線を抜かれます。読み違えた手口は、その機器にはもう通じません。</li>
  <li><b>星</b>: ①社内に侵入 ②重要データを半分以上奪う ③追跡度50%未満で達成。</li>
  <li><b>ランク戦</b>: 道具と守りの予算が全員同じ。実力だけでレートが動きます。</li></ol>
  <p><b>連続潜入</b>は、能力を選びながら5社を続けて攻めるモードです。撤収するまで戦利品は確定しません。</p>
  <p>操作はボタンでも、端末にコマンドを打っても行えます(<code>help</code> で一覧)。<br><b>パソコンでのプレイがおすすめです。</b>スマホは横向きにしてください。</p>
  <p class="note">すべて架空の会社へのゲーム内の攻撃です。実在の機器への攻撃は犯罪です。</p>${btn('close', '', 'はじめる', 'class="primary big"')}`);
