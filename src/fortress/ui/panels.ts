// 盤の横（スマホでは下）に出る、各画面の中身。
import { MAX_TICKS, TICKS_PER_SECOND, resultOf, type Battle } from '../game/battle';
import { ABILITIES, BUILDINGS, BUILDING_IDS, UNITS, UNIT_IDS, type AbilityId, type UnitId } from '../game/content';
import { LEAGUES, leagueOf } from '../game/league';
import { armySize, capacity, coreLevel, countOf, income, limitOf, researchCost, upgradeCost, type Outcome, type Player, type Target } from '../game/rules';
import type { DefenseRecord, Rank } from '../net/backend';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const btn = (act: string, id: string | number, label: string, extra = '') =>
  `<button type="button" data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
const primary = 'class="primary"';
const off = (disabled: boolean, other = '') => (disabled ? 'disabled' : other);

export function topHtml(p: Player | null): string {
  if (!p) return '<b class="logo">ゼロデイ要塞</b>';
  const league = leagueOf(p.trophies);
  return `<b class="logo">ゼロデイ要塞</b><span class="chip">${league.icon} ${esc(p.name)}</span><span class="chip">🏆 ${p.trophies}</span><span class="chip">🪙 ${p.coins}</span>`;
}

export function homeHtml(p: Player, now: number): string {
  const gain = income(p, now);
  const league = leagueOf(p.trophies);
  const next = LEAGUES.find((l) => l.min > p.trophies);
  const shield = p.shieldUntil > now ? `<p class="note">🛡 攻撃を受けたため、あと${Math.ceil((p.shieldUntil - now) / 3_600_000)}時間は他の人から狙われません。</p>` : '';
  return `<h2>あなたのネットワーク</h2>
    <p>${league.icon} ${league.name}リーグ${next ? `（${next.name}まであと${next.min - p.trophies}）` : ''}<br>管理サーバー Lv${coreLevel(p.base)}</p>${shield}
    ${btn('targets', '', '⚔️ 攻撃する相手を探す', 'class="primary big"')}
    <div class="grid2">${btn('edit', '', '🛠 守りを作る')}${btn('lab', '', '🧬 攻撃ツール')}${btn('defenses', '', '📜 防衛の記録')}${btn('ranking', '', '🏆 ランキング')}</div>
    ${btn('collect', '', gain ? `💰 稼働収益 🪙${gain} を受け取る` : '💰 稼働収益はまだありません', off(!gain))}
    ${btn('help', '', '❓ 遊び方')}`;
}

/** 守りを作る画面。選んだ設備の詳細か、置ける設備の一覧 */
export function editHtml(p: Player, selected: number, placing: string): string {
  const b = p.base.find((s) => s.id === selected);
  const back = btn('home', '', '← 戻る');
  if (b) {
    const spec = BUILDINGS[b.type];
    const cost = upgradeCost(b);
    const locked = b.type !== 'core' && b.level >= coreLevel(p.base);
    const stat = (lv: number) => `耐久 ${spec.hp[lv - 1]}${spec.dps ? ` ／ 威力 ${spec.dps[lv - 1]}` : ''}`;
    return `<h2>${spec.icon} ${spec.name} Lv${b.level}</h2><p>${spec.role}</p><p class="real">🔎 現実では：${spec.real}</p>
      <p>${b.type === 'sandbox' ? `威力 ${spec.dps?.[b.level - 1]}` : stat(b.level)}${cost === null ? '' : `<br><small>強化後：${b.type === 'sandbox' ? `威力 ${spec.dps?.[b.level]}` : stat(b.level + 1)}</small>`}</p>
      <p class="note">動かすには、盤の空いたマスをタップします。</p>
      ${cost === null ? '<p>最大レベルです。</p>' : btn('upgrade', b.id, locked ? '管理サーバーの強化が必要' : `強化する 🪙${cost}`, off(locked || p.coins < cost, primary))}
      <div class="grid2">${btn('deselect', '', '選択をやめる')}${back}</div>`;
  }
  const items = BUILDING_IDS.filter((id) => id !== 'core').map((id) => {
    const spec = BUILDINGS[id];
    const have = countOf(p.base, id);
    const max = limitOf(p.base, id);
    const full = have >= max;
    return `<li class="${placing === id ? 'on' : ''}"><span class="icon">${spec.icon}</span><div><b>${spec.name}</b> <small>${have}/${max}</small><br><small>${spec.role}</small></div>
      ${btn('place', id, placing === id ? 'やめる' : `🪙${spec.cost}`, off(placing !== id && (full || p.coins < spec.cost), primary))}</li>`;
  }).join('');
  return `<h2>守りを作る</h2><p class="note">${placing ? '光っているマスをタップして設置します。' : '盤の設備をタップすると、強化と移動ができます。'}</p>
    <ul class="list">${items}</ul>${back}`;
}

export function labHtml(p: Player): string {
  const used = armySize(p.army);
  const cap = capacity(p.base);
  const items = UNIT_IDS.map((id) => {
    const spec = UNITS[id];
    const lv = p.levels[id];
    const cost = researchCost(lv);
    const locked = lv >= coreLevel(p.base) + 1;
    return `<li class="unit"><span class="icon">${spec.icon}</span><div><b>${spec.name}</b> <small>Lv${lv} ／ 枠${spec.size}</small><br><small>${spec.role}</small><br><small class="real">現実では：${spec.real}</small></div>
      <div class="count">${btn('army-less', id, '−', off(!p.army[id]))}<b>${p.army[id]}</b>${btn('army-more', id, '＋', off(used + spec.size > cap))}</div>
      ${cost === null ? '<small>最大</small>' : btn('research', id, locked ? '管理サーバーの強化が必要' : `強化 🪙${cost}`, off(locked || p.coins < cost, 'class="wide"'))}</li>`;
  }).join('');
  return `<h2>攻撃ツール</h2><p>編成 <b>${used}/${cap}</b><progress max="${cap}" value="${used}"></progress></p><ul class="list">${items}</ul>${btn('home', '', '← 戻る')}`;
}

export function targetsHtml(targets: Target[], selected: string, p: Player): string {
  const items = targets.map((t) => `<li class="${t.id === selected ? 'on' : ''}"><span class="icon">${leagueOf(t.trophies).icon}</span>
    <div><b>${esc(t.name)}</b>${t.cpu ? ' <small class="tag">CPU</small>' : ''}<br><small>🏆 ${t.trophies} ／ 盗めるコイン 最大🪙${t.loot}</small></div>${btn('preview', t.id, '偵察')}</li>`).join('');
  const chosen = targets.find((t) => t.id === selected);
  const empty = armySize(p.army) === 0;
  return `<h2>どのPCを狙う？</h2><ul class="list">${items}</ul>
    ${empty ? '<p class="error">攻撃ツールが編成されていません。「攻撃ツール」で編成してください。</p>' : ''}
    ${chosen ? btn('raid', chosen.id, `⚔️ ${esc(chosen.name)} に侵入する`, off(empty, 'class="primary big"')) : '<p class="note">相手を「偵察」すると、守りが盤に表示されます。</p>'}
    <div class="grid2">${btn('targets', '', '🔄 別の相手')}${btn('home', '', '← 戻る')}</div>`;
}

export interface Deck { battle: Battle; selected: UnitId | AbilityId; started: boolean; replay: boolean; title: string; coach: string }

/** 戦闘中に何度も書き換える部分。ボタンと分けることで、タップが取りこぼされない */
export function scoreHtml(b: Battle): string {
  const r = resultOf(b);
  const left = Math.ceil((MAX_TICKS - b.tick) / TICKS_PER_SECOND);
  return `<b class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</b><b>${r.percent}%</b><span>⏱ ${left}秒</span>`;
}

export function battleHtml(d: Deck): string {
  const b = d.battle;
  const head = `<h2>${esc(d.title)}</h2><div class="score">${scoreHtml(b)}</div>`;
  if (d.replay) return `${head}<p class="note">記録された攻撃を再生しています。守りの弱い場所を確認しましょう。</p>${btn('defenses', '', '← 記録に戻る')}`;
  const units = UNIT_IDS.filter((id) => b.army[id] > 0 || d.selected === id).map((id) =>
    btn('pick', id, `<span class="icon">${UNITS[id].icon}</span><b>×${b.army[id]}</b><small>${UNITS[id].name}</small>`, `class="card ${d.selected === id ? 'on' : ''}" ${off(!b.army[id])}`)).join('');
  const skills = (Object.keys(ABILITIES) as AbilityId[]).map((id) =>
    btn('pick', id, `<span class="icon">${ABILITIES[id].icon}</span><b>×${b.abilities[id]}</b><small>${ABILITIES[id].name}</small>`, `class="card skill ${d.selected === id ? 'on' : ''}" ${off(!b.abilities[id])}`)).join('');
  const help = d.selected in UNITS ? UNITS[d.selected as UnitId].role : ABILITIES[d.selected as AbilityId].role;
  return `${head}${d.coach ? `<p class="coach">🎓 ${d.coach}</p>` : ''}<div class="deck">${units}${skills}</div><p class="note">${help}</p>
    ${btn('retreat', '', d.started ? '撤退する（今の戦果で終了）' : 'やめて戻る')}`;
}

export function resultHtml(o: Outcome): string {
  const r = o.result;
  return `<div class="overlay"><div class="dialog" role="dialog"><h2>${r.stars ? '侵入成功！' : '侵入失敗'}</h2>
    <p class="bigstars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</p>
    <p>破壊 ${r.percent}% ／ 🪙 +${o.coins} ／ 🏆 ${o.trophies >= 0 ? '+' : ''}${o.trophies}</p>
    ${r.stars ? '' : '<p class="note">ヒント：壁の薄い側から入り、打たれ強いトロイの木馬を先に送ると生き残りやすくなります。</p>'}
    <div class="row">${btn('targets', '', '⚔️ 次の相手', primary)}${btn('home', '', '自分の基地へ')}</div></div></div>`;
}

export function retryHtml(): string {
  return `<div class="overlay"><div class="dialog" role="dialog"><h2>結果を送れませんでした</h2>
    <p>通信が途切れたようです。電波の良い場所で、もう一度送ってください。</p>
    <div class="row">${btn('resend', '', 'もう一度送る', primary)}${btn('home', '', '自分の基地へ')}</div></div></div>`;
}

export function defensesHtml(list: DefenseRecord[], online: boolean): string {
  const items = list.map((d) => `<li><span class="icon">${d.outcome.result.stars ? '💥' : '🛡'}</span><div><b>${esc(d.attacker)}</b><br>
    <small>${new Date(d.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ／ ${d.outcome.result.stars ? `突破された（${d.outcome.result.percent}%・-🪙${d.outcome.coins}）` : '守り切った'} ／ 🏆 ${-d.outcome.trophies >= 0 ? '+' : ''}${-d.outcome.trophies}</small></div>${btn('replay', d.id, '再生')}</li>`).join('');
  return `<h2>防衛の記録</h2>${items ? `<ul class="list">${items}</ul>` : `<p class="note">まだ攻撃されていません。${online ? '他の人があなたを攻めると、ここに残ります。' : 'しばらくすると、CPUが攻めてきます。'}</p>`}
    <div class="grid2">${btn('edit', '', '🛠 守りを直す')}${btn('home', '', '← 戻る')}</div>`;
}

export function rankingHtml(list: Rank[], online: boolean): string {
  const rows = list.map((r) => `<li class="${r.me ? 'on' : ''}"><span class="icon">${r.place <= 3 ? '👑' : leagueOf(r.trophies).icon}</span><div><b>${r.place}位 ${esc(r.name)}</b></div><b>🏆 ${r.trophies}</b></li>`).join('');
  return `<h2>全国ランキング</h2>${!online ? '<p class="note">全国ランキングと対人マッチングは、サーバーの公開後に使えるようになります。今はCPUの相手と、この端末の記録で遊べます。</p>'
    : rows ? `<ul class="list">${rows}</ul>` : '<p class="note">まだ順位がありません。攻撃して最初の1位になりましょう。</p>'}${btn('home', '', '← 戻る')}`;
}

export function helpHtml(): string {
  return `<div class="overlay"><div class="dialog" role="dialog"><h2>ゼロデイ要塞へようこそ</h2>
    <ol><li><b>守りを作る</b>：サーバーや対策を置いて、自分のネットワークを固めます。</li>
    <li><b>攻める</b>：相手を選び、外周からマルウェアを送り込みます。守りは自動で反撃します。</li>
    <li><b>強くする</b>：奪ったコインで、守りと攻撃ツールを強化します。</li></ol>
    <p class="note">ここでの攻撃はすべてゲームの中の架空のものです。</p>${btn('close-help', '', 'はじめる', 'class="primary big"')}</div></div>`;
}
