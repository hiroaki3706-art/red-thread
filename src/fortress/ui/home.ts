// 起動画面、デスクトップ、依頼、戦績、図鑑、ランク戦の受付。
import { MISSIONS, MISSION_IDS, TUTORIAL_REWARD, type Player } from '../game/rules';
import { DIVISIONS, RANKED_BUDGET, divisionOf, layoutPoints } from '../game/ranked';
import { ACHIEVEMENTS, UNLOCKS, levelOf, nextLevelXp, unlockLevel, unlocked, type UnlockId } from '../game/progress';
import { GRADES } from '../game/world';
import type { DefenseRecord } from '../net/backend';
import { appIcon, badge, logo, type AppId } from './art';
import { TITLE, btn, esc } from './panels';

const BOOT = ['BIOS 2.14 … OK', 'Loading kernel … OK', 'Mounting /secure … OK', 'Starting network service … OK', 'VPN tunnel established (198.51.100.23)', 'Operator console ready.'];

export const titleHtml = (p: Player | null) => `<div class="title"><div class="boot">${BOOT.map((l, i) => `<p style="animation-delay:${i * 0.18}s">${l}</p>`).join('')}</div>
  <h1>${logo}${TITLE}</h1><p class="lead">守る者と、破る者。</p>
  ${p && !p.tutorialDone ? `${btn('tutorial', '', `チュートリアルから始める(報酬 ${TUTORIAL_REWARD})`, 'class="primary big"')}${btn('enter', '', 'スキップして起動', 'class="big"')}`
    : btn('enter', '', p ? 'ログイン' : '接続しています…', `class="primary big" ${p ? '' : 'disabled'}`)}
  <p class="note">パソコンでのプレイがおすすめです。登場する会社・機器はすべて架空です。</p></div>`;

const APP_LIST: [string, AppId, string][] = [
  ['incident', 'logs', '緊急対応'], ['ranked', 'ranked', 'ランク戦'], ['targets', 'attack', '通常ハッキング'], ['defense', 'defense', 'セキュリティ'], ['tools', 'tools', '攻撃ツール'],
  ['missions', 'missions', '依頼'], ['logs', 'missions', '監視ログ'], ['stats', 'stats', '戦績'], ['ranking', 'ranking', 'ランキング'],
  ['codex', 'codex', '図鑑'], ['tutorial', 'tutorial', 'チュートリアル'], ['settings', 'settings', '設定'],
];
const claimable = (p: Player) => MISSION_IDS.filter((m) => !p.daily.claimed.includes(m) && p.daily.progress[m] >= MISSIONS[m].goal).length;

export const desktopHtml = (p: Player) => `<div class="desktop">${APP_LIST.map(([act, art, name]) => {
  const locked = (act === 'incident' || act === 'ranked') && !unlocked(p, act as UnlockId);
  const extra = locked ? `<small>Lv${unlockLevel(act as UnlockId)}で解放</small>` : act === 'missions' && claimable(p) ? `<em>${claimable(p)}</em>` : '';
  return btn(act, '', `${appIcon(art)}<span>${name}</span>${extra}`, `class="app ${locked ? 'locked' : ''}"`);
}).join('')}</div>`;

export function inboxHtml(p: Player, records: DefenseRecord[], gain: number): string {
  const mail = (from: string, subject: string, act: string, label: string) =>
    `<li><div><b>${from}</b><br><small>${subject}</small></div>${btn(act, '', label)}</li>`;
  const latest = records[0];
  const soon = UNLOCKS.find((u) => u.level > levelOf(p.xp));
  const list = [
    soon ? `<li><div><b>レベル ${levelOf(p.xp)}</b><br><small>あと経験値 ${(nextLevelXp(p.xp) ?? p.xp) - p.xp} でLv${levelOf(p.xp) + 1}。次の解放: Lv${soon.level} ${soon.name}</small></div></li>` : '',
    !p.tutorialDone ? mail('教育担当', `まだ研修を受けていませんね。修了で資金${TUTORIAL_REWARD}を支給します。`, 'tutorial', '受ける') : '',
    latest ? mail('監視システム', latest.outcome.result.stars ? `【警告】${esc(latest.attacker)} に侵入されました` : `${esc(latest.attacker)} の侵入を防ぎました`, 'logs', '確認') : '',
    claimable(p) ? mail('依頼主', `達成した依頼が${claimable(p)}件あります`, 'missions', '受取') : mail('依頼主', '今日の依頼を確認してください', 'missions', '開く'),
    mail('経理', gain ? `稼働収益 ${gain} を受け取れます` : '稼働収益は時間がたつと貯まります', 'collect', '受取'),
  ].join('');
  return `<p class="note">資金は、ハッキングの戦利品、依頼の報酬、防御の成功、稼働収益で増えます。ランク戦では資金も道具の強さも関係ありません。</p><ul class="list">${list}</ul>`;
}

export function missionsHtml(p: Player): string {
  return `<p class="note">毎日0時に更新されます。</p><ul class="list">${MISSION_IDS.map((id) => {
    const m = MISSIONS[id];
    const done = Math.min(m.goal, p.daily.progress[id]);
    const claimed = p.daily.claimed.includes(id);
    return `<li><div><b>${m.name}</b><br><small>${done}/${m.goal} ・ 報酬 ${m.reward}</small></div>${btn('claim', id, claimed ? '受取済' : '受け取る', claimed || done < m.goal ? 'disabled' : 'class="primary"')}</li>`;
  }).join('')}</ul>`;
}

export function statsHtml(p: Player): string {
  const s = p.stats;
  const rate = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '-');
  const rows: [string, string | number][] = [
    ['攻撃回数', s.raids], ['成功率', rate(s.wins, s.raids)], ['平均の星', s.raids ? (s.stars / s.raids).toFixed(1) : '-'], ['星3の回数', s.perfect],
    ['防御成功', s.defended], ['防御率', rate(s.defended, s.defended + s.breached)], ['ランクのレート', p.rating], ['今季のランク戦', `${p.rankedPlayed}戦`],
  ];
  const next = nextLevelXp(p.xp);
  const badges = ACHIEVEMENTS.map((a) => {
    const v = Math.min(a.goal, a.value(p));
    return `<li class="${v >= a.goal ? 'on' : ''}"><div><b>${v >= a.goal ? '✓ ' : ''}${a.name}</b><br><small>${a.text}</small></div><small>${v}/${a.goal}</small></li>`;
  }).join('');
  return `<p><b>レベル ${levelOf(p.xp)}</b> <small>経験値 ${p.xp}${next ? ` / ${next}` : ''}</small></p>
    <h3>解放されるもの</h3><ul class="list">${UNLOCKS.map((u) => `<li class="slim ${unlocked(p, u.id) ? 'on' : ''}"><div>${u.name}</div><small>Lv${u.level}</small></li>`).join('')}</ul>
    <dl class="stat">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><h3>実績</h3><ul class="list">${badges}</ul>`;
}

const CODEX: [string, string, string][] = [
  ['ポートスキャン', 'どの通信の入口(ポート)が開いているかを調べる行為。攻撃の下見に使われます。', '使わないサービスを止め、侵入検知で大量の接続確認に気づく。'],
  ['脆弱性の悪用', 'ソフトの欠陥を突いて侵入します。欠陥には管理番号が付き、影響するバージョンが公表されます。', '更新(修正パッチ)を早く当てる。使っているソフトとバージョンを把握する。'],
  ['パスワード解析', '漏えいした情報や個人の事情から候補を作り、試します。', '使い回さず、長くて推測できないものにする。多要素認証を使う。'],
  ['フィッシング', '相手の事情に合わせた偽メールで、添付やリンクを開かせます。', '件名に心当たりがあっても送り元を確かめる。訓練とメール対策。'],
  ['SQLインジェクション', '入力欄に命令文を混ぜて、データベースから情報を引き出します。', 'アプリ側で入力を命令として扱わない作りにする。WAFで遮断する。'],
  ['権限昇格と横移動', '弱い権限で入った後、管理者権限を奪い、盗んだ認証情報で次の機器へ移ります。', '権限を最小にし、端末監視と通信の区画分けをする。'],
  ['ランサムウェア', 'データを暗号化し、復旧と引き換えに金銭を要求します。', '切り離した場所にバックアップを持ち、復旧を練習する。'],
  ['ゼロデイ', 'まだ修正のない未知の欠陥を使う攻撃です。', '侵入される前提で、監視と区画分けで被害を小さくする。'],
];

export const codexHtml = () => `<p class="note">ゲームの手口は、現実の考え方を簡略化したものです。他人の機器を実際に攻撃することは犯罪です。</p>${
  CODEX.map(([name, how, guard]) => `<details><summary>${name}</summary><p>${how}</p><p class="hl-line">守り方: ${guard}</p></details>`).join('')}`;

export function rankedHtml(p: Player): string {
  const d = divisionOf(p.rating);
  const rank = DIVISIONS.findIndex((x) => x.name === d.name);
  const next = DIVISIONS[rank + 1];
  const ladder = DIVISIONS.map((x, i) => `<li class="${i === rank ? 'now' : ''}">${badge(x.color, i, 20)}<b>${x.name}</b><small>${x.min ? `${x.min}〜` : '〜1049'} ・ ${GRADES[i].options}択 ・ 追跡×${GRADES[i].noise}</small></li>`).join('');
  return `<p class="row-line">${badge(d.color, rank, 44)}<span><b>${d.name}</b> レート ${p.rating}<br><small>${next ? `${next.name}まであと ${next.min - p.rating}` : '最高ランク'} ・ ${p.season} シーズン ${p.rankedPlayed}戦</small></span></p>
    <p>道具と守りの予算は<b>どのランクでも全員同じ</b>。ランクが上がると、読み解きの選択肢が増え、追跡が速くなります。</p>
    ${btn('ranked-find', '', '▶ 対戦相手を探す', 'class="primary big"')}${btn('ranked-edit', '', `ランク用の守りを組む(${layoutPoints(p.layout)}/${RANKED_BUDGET}pt)`, 'class="big"')}
    <ol class="ladder">${ladder}</ol><p class="note">毎月シーズンが切り替わり、レートの差は半分に縮まります。</p>`;
}
