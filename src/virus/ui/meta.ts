// マイPC（設備の強化）。
import { MAX_LEVEL, UPGRADES, rankName, upgradeCost, type Profile, type UpgradeId } from '../base/profile';
import { btn } from './html';

export const wallet = (p: Profile) => `<p class="wallet">🪙 ${p.coins} ／ 🏆 ${p.trophies} ／ ${rankName(p.trophies)}</p>`;

export function baseHtml(p: Profile): string {
  const racks = (Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
    const u = UPGRADES[id];
    const level = p.levels[id];
    const cost = upgradeCost(level);
    return `<li><span class="rack-icon">${u.icon}</span><div><b>${u.name}</b> Lv${level}/${MAX_LEVEL}<br><small>${u.effect(level)}${cost === null ? '' : ` → ${u.effect(level + 1)}`}</small></div>
      ${cost === null ? '<b>最大</b>' : btn('buy', id, `強化 🪙${cost}`, p.coins < cost ? 'disabled' : 'class="primary"')}</li>`;
  }).join('');
  return `<div class="home"><h1 class="logo small">💻 マイPC</h1>${wallet(p)}
    <div class="window panel"><div class="titlebar">デバイス マネージャー</div><div class="window-body">
      <ul class="racks">${racks}</ul>
      <p class="note">コインは、問題のクリアや対戦で手に入ります。設備はCPU戦で効きます（対人戦は同じ条件）。</p></div></div>
    <div class="row center">${btn('cpu', 'defender', '⚔️ CPUと攻防戦', 'class="primary"')}${btn('home', '', '🏠 ホームへ戻る')}</div></div>`;
}

