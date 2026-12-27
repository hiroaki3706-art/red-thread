// 今週の標的の画面: 受付、順位、結果。
import type { Result } from '../game/battle';
import { CHALLENGE_REWARD, challengeBattle, scoreOf } from '../game/challenge';
import type { Player } from '../game/rules';
import type { Rank } from '../net/backend';
import { stars } from './art';
import { TITLE, btn, esc } from './panels';

export function challengeHtml(p: Player, list: Rank[], online: boolean): string {
  const c = p.challenge;
  const { world } = challengeBattle(c.week);
  const rows = list.map((r) => `<li class="${r.me ? 'on' : ''}"><div><b>${r.place}位 ${esc(r.name)}</b></div><b>${r.rating}</b></li>`).join('');
  return `<h2>${esc(world.company)}(${world.kind})</h2>
    <p>全員が<b>同じ会社を、同じ道具で</b>攻めます。何度でも挑戦でき、いちばん良い点が残ります。月曜に標的が入れ替わります。</p>
    <p class="note">点は、星 → 奪ったデータの量 → 追跡度の低さの順で決まります。追跡されると0点。今週はじめて得点すると、資金${CHALLENGE_REWARD.coins}と経験値${CHALLENGE_REWARD.xp}。</p>
    <p>自己ベスト <b>${c.best}</b> 点 ${c.best ? `(奪取${c.percent}% / 追跡度${c.trace}%)` : ''} ・ 挑戦 ${c.tries} 回</p>
    ${btn('challenge-start', '', '▶ 挑戦する', 'class="primary big"')}
    <h3>${online ? '全国の順位' : 'この端末の記録'}</h3>${rows ? `<ul class="list">${rows}</ul>` : '<p class="note">まだ記録がありません。最初の点を取りましょう。</p>'}
    ${online ? '' : '<p class="note">全国順位は、対戦サーバーの公開後に使えるようになります。</p>'}${btn('home', '', '← ホームへ')}`;
}

export function challengeResultHtml(r: Result, best: number, message: string): string {
  const score = scoreOf(r);
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true"><h2>${r.caught ? '追跡されました' : '今週の標的の結果'}</h2><p>${stars(r.stars)}</p>
    <p class="score">${score} 点</p><p>奪取データ ${r.percent}% / 追跡度 ${r.trace}%</p><p>${score && score >= best ? '自己ベストです！' : `自己ベストは ${best} 点`}</p>
    ${message ? `<p class="note">${message}</p>` : ''}<div class="row">${btn('challenge-start', '', 'もう一度', 'class="primary"')}${btn('share', '', '結果をコピー')}${btn('challenge', '', '順位を見る')}</div></div></div>`;
}

export const challengeShare = (r: Result, week: string) =>
  `${TITLE} 今週の標的(${week}週): ${scoreOf(r)}点 ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} / 奪取${r.percent}% / 追跡度${r.trace}%`;
