// マイPC（自分のパソコンのセキュリティ対策）。
import { MAX_LEVEL, UPGRADES, rankName, securityScore, upgradeCost, type Profile } from '../base/profile';
import { DEFENSE_IDS } from '../heist/engine';
import { btn } from './html';

export const wallet = (p: Profile) => `<p class="wallet">🪙 ${p.coins} ／ 🏆 ${p.trophies} ／ ${rankName(p.trophies)}</p>`;

export function baseHtml(p: Profile): string {
  const items = DEFENSE_IDS.map((id) => {
    const u = UPGRADES[id];
    const level = p.levels[id];
    const cost = upgradeCost(level);
    return `<li><span class="rack-icon">${u.icon}</span><div><b>${u.name}</b> <span class="state ${level ? 'on' : ''}">${level ? `Lv${level}/${MAX_LEVEL}` : '未導入'}</span><br>
      <small>${u.about}<br>今：${u.effect(level)}${cost === null ? '' : `<br>次：${u.effect(level + 1)}`}</small></div>
      ${cost === null ? '<b>最大</b>' : btn('buy', id, `${level ? '強化' : '導入'} 🪙${cost}`, p.coins < cost ? 'disabled' : 'class="primary"')}</li>`;
  }).join('');
  const score = securityScore(p.levels);
  return `<div class="home"><h1 class="logo small">💻 マイPC</h1>${wallet(p)}
    <div class="window panel wide"><div class="titlebar">NIGHT-PC のセキュリティ</div><div class="window-body">
      <div class="shield ${score >= 70 ? 'good' : score >= 45 ? 'fair' : 'weak'}"><b>${score}</b><span>セキュリティ スコア<br>${score >= 70 ? '守りは固い状態です' : score >= 45 ? 'まだ穴があります' : '攻撃されやすい状態です'}</span></div>
      <ul class="racks">${items}</ul>
      <p class="note">ここの対策は、あなたが<b>防御側</b>のとき（CPU戦・オンライン）に効きます。コインは、問題のクリアや対戦で手に入ります。</p></div></div>
    <div class="row center">${btn('cpu', 'defender', '🛡 この守りで攻撃を受ける', 'class="primary"')}${btn('home', '', '🏠 ホームへ戻る')}</div></div>`;
}
