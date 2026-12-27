// マイPC（設備の強化）と、ウイルス工房（問題づくり）。
import { MAX_LEVEL, UPGRADES, rankName, upgradeCost, type Profile, type UpgradeId } from '../base/profile';
import { MAX_DECOYS, MAX_PARTS, PART_IDS, PART_LABELS, TITLE_MAX, WORDS_MAX } from '../maker/code';
import { btn, esc } from './html';

export const wallet = (p: Profile) => `<p class="wallet">🪙 ${p.coins} ／ 🏆 ${p.trophies} ／ ${rankName(p.trophies)}</p>`;

export function baseHtml(p: Profile, cpuLevel: number): string {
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
      <p class="note">コインは、問題のクリアや対戦で手に入ります。設備は対戦で効きます。</p></div></div>
    <div class="row center">${btn('cpu', '', `⚔️ CPU Lv${cpuLevel} に挑む`, 'class="primary"')}${btn('home', '', '🏠 ホームへ戻る')}</div></div>`;
}

export function makerHtml(p: Profile, notice: string): string {
  const parts = PART_IDS.map((id, i) => `<label class="part"><input type="checkbox" name="parts" value="${id}" ${i === 0 ? 'checked' : ''}> <b>${PART_LABELS[id][0]}</b><small>${PART_LABELS[id][1]}</small></label>`).join('');
  const decoys = Array.from({ length: MAX_DECOYS + 1 }, (_, i) => `<option value="${i}" ${i === 3 ? 'selected' : ''}>${i}個</option>`).join('');
  const works = p.works.map((w) => `<li><div class="name"><b>${esc(w.title)}</b></div><div class="row">${btn('play-work', w.code, '遊ぶ')}${btn('copy-work', w.code, 'URLをコピー')}</div></li>`).join('');
  return `<div class="home"><h1 class="logo small">🛠 ウイルス工房</h1>
    <div class="window panel"><div class="titlebar">新しい感染を作る</div><div class="window-body">
      <form data-maker class="maker">
        <label>タイトル <input name="title" maxlength="${TITLE_MAX}" placeholder="例：深夜の罠" autocomplete="off"></label>
        <label>ウイルスの最初の言葉 <input name="greeting" maxlength="${WORDS_MAX}" placeholder="例：見つけられるかな" autocomplete="off"></label>
        <fieldset><legend>仕掛け（1〜${MAX_PARTS}個）</legend>${parts}</fieldset>
        <label>まぎらわしい正規ソフト <select name="decoys">${decoys}</select></label>
        <label><input type="checkbox" name="live" checked> 考えている間もウイルスが動く</label>
        <button class="primary">テストプレイへ</button>
      </form>
      <p class="error" role="alert">${esc(notice)}</p>
      <p class="note">自分でクリアできた問題だけ、URLで友だちに配れます。</p></div></div>
    <div class="window panel"><div class="titlebar">公開した作品</div><div class="window-body">
      ${works ? `<ul class="list">${works}</ul>` : '<p>まだありません。上のフォームで作って、テストプレイでクリアするとここに並びます。</p>'}</div></div>
    <div class="row center">${btn('home', '', '🏠 ホームへ戻る')}</div></div>`;
}
