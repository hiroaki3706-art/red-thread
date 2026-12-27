// 連続潜入の画面と進行。進み具合は端末に残すので、閉じても続きから遊べる。
import { act, limitOf, type Action, type Battle } from '../game/battle';
import { operationSeed, type Player } from '../game/rules';
import {
  CLEAR_BONUS, PERKS, QUIET_BONUS, QUIET_LINE, REWARDS_PER_DAY, RULES, STAGES, advance, freshProgress, haulOf, heatFrom, offerOf, ruleOf, stageBattle,
  type PerkId, type Progress, type RuleId, type StageLog,
} from '../game/operation';
import { conditionOf, worldOf } from '../game/world';
import type { Backend } from '../net/backend';
import { TITLE, btn } from './panels';

const RUN_KEY = 'ops-run';

export interface Run {
  seed: number;
  stages: StageLog[];
  /** 最後の社に潜入中 */
  active: boolean;
  picked: PerkId | null;
}

/** 潜入中の社の情報(操作パネルに出す) */
export interface StageView { stage: number; rule: RuleId; now: number; unbanked: number; left: number | null }

const startOf = (run: Run, level: number, index: number, before: Progress): Battle =>
  stageBattle(run.seed, index, [...before.perks, run.stages[index].perk], before.heat, level);

/** 終わった社までの進み具合と、潜入中の盤面を作り直す */
export function restore(run: Run, level: number): { progress: Progress; battle: Battle | null } {
  let progress = freshProgress();
  const done = run.stages.length - (run.active ? 1 : 0);
  for (let i = 0; i < done; i++) {
    const battle = startOf(run, level, i, progress);
    run.stages[i].actions.forEach((a) => act(battle, a));
    progress = advance(run.seed, progress, run.stages[i].perk, battle);
  }
  if (!run.active) return { progress, battle: null };
  const battle = startOf(run, level, done, progress);
  run.stages[done].actions.forEach((a) => act(battle, a));
  return { progress, battle };
}

export const viewOf = (run: Run, progress: Progress, battle: Battle): StageView => {
  const rule = ruleOf(run.seed, progress.cleared);
  const perks = [...progress.perks, run.stages[run.stages.length - 1].perk];
  return {
    stage: progress.cleared, rule, unbanked: progress.unbanked, now: haulOf(battle, progress.cleared, rule, perks),
    left: battle.mods.limit === undefined ? null : limitOf(battle) - battle.count,
  };
};

export function loadRun(player: Player): Run | null {
  try {
    const run = JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null') as Run | null;
    return run && player.operation.open && run.seed === operationSeed(player) ? run : null;
  } catch {
    return null;
  }
}

export function saveRun(run: Run | null): void {
  try {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch (error) {
    console.warn('Could not save the operation', error);
  }
}

export async function startRun(backend: Backend): Promise<{ player: Player; run: Run; error: string }> {
  const { player, error } = await backend.command({ type: 'op-start' });
  const run: Run = { seed: operationSeed(player), stages: [], active: false, picked: null };
  if (!error) saveRun(run);
  return { player, run, error };
}

const rewardsLeft = (p: Player) => Math.max(0, REWARDS_PER_DAY - p.operation.rewarded);
const record = (p: Player) => `<p class="note">自己ベスト: ${p.operation.bestDepth}社突破 / 戦利品 ${p.operation.bestHaul}</p>`;

export function hubHtml(p: Player, run: Run | null): string {
  const home = btn('home', '', '← ホームへ');
  if (!run) {
    return `<h2>連続潜入</h2><p>${STAGES}社を続けて攻めます。奥の会社ほど守りが堅く、戦利品も大きくなります。</p>
      <ul class="weak"><li>社に入る前に、<b>能力を1つ</b>選ぶ(毎回ちがう3択)</li><li>社を抜けるたびに<b>「撤収」か「次へ」</b>を選ぶ</li>
      <li class="bad">追跡されるか、何も持ち出せないと、<b>戦利品は全部なくなる</b></li><li>追跡度の一部は、次の会社に持ち越される</li></ul>
      ${record(p)}<p class="note">資金と経験値がもらえるのは、今日はあと${rewardsLeft(p)}回。挑戦は何度でもできます。</p>
      ${btn('op-start', '', '▶ 潜入を始める', 'class="primary big"')}${home}`;
  }
  const { progress } = restore(run, p.operation.level);
  if (progress.failed || progress.cleared >= STAGES) {
    return `<h2>結果の確定</h2><p>挑戦は終わりました。結果を送ってください。</p>${btn('op-bank', '', '結果を確定する', 'class="primary big"')}${home}`;
  }
  const stage = progress.cleared;
  const seed = run.seed;
  const rule = RULES[ruleOf(seed, stage)];
  const preview = stageBattle(seed, stage, progress.perks, progress.heat, p.operation.level);
  const condition = conditionOf(preview.seed);
  const world = worldOf(preview.seed);
  const offer = offerOf(seed, stage, progress.perks).map((id, i) =>
    btn('op-perk', id, `<b>${i + 1}. ${PERKS[id].name}</b><small>${PERKS[id].text}</small>`, `class="op perk" aria-pressed="${run.picked === id}"`)).join('');
  const owned = progress.perks.map((id) => `<small class="tag" title="${PERKS[id].text}">${PERKS[id].name}</small>`).join(' ');
  return `<p class="pot">${stage ? '持ち出し中の戦利品' : '戦利品'} <b>${progress.unbanked}</b></p>
    <h2>${stage + 1}社目: ${world.company}</h2><p class="case">${world.kind} ・ ${condition.name}。${condition.text}</p>
    <p class="stake"><b>${rule.name}</b> ${rule.text}${progress.heat ? `<br>追跡度 ${progress.heat} を持ち越して始まります。` : ''}</p>
    <h3>能力を1つ選ぶ</h3><div class="ops">${offer}</div>${owned ? `<p>持っている能力: ${owned}</p>` : ''}
    ${btn('op-enter', '', run.picked ? `▶ ${stage + 1}社目に潜入する` : '能力を選んでください', `class="primary big" ${run.picked ? '' : 'disabled'}`)}
    ${stage ? btn('op-bank', '', `撤収して ${progress.unbanked} を持ち帰る`, 'class="big"') : ''}
    <p class="note">追跡度${QUIET_LINE}未満で抜けると、その社の戦利品が${QUIET_BONUS}倍。${STAGES}社すべて抜けると合計が${CLEAR_BONUS}倍。</p>${home}`;
}

/** 左側に出す、5社の道のり */
export function boardHtml(p: Player, run: Run | null): string {
  const progress = run ? restore(run, p.operation.level).progress : freshProgress();
  const cards = Array.from({ length: STAGES }, (_, i) => {
    const state = !run ? '' : i < progress.cleared ? 'done' : i === progress.cleared ? (progress.failed ? 'lost' : 'now') : '';
    const rule = run && i <= progress.cleared ? RULES[ruleOf(run.seed, i)].name : '情報なし';
    const label = state === 'done' ? '突破' : state === 'now' ? '次の標的' : state === 'lost' ? '失敗' : '未到達';
    return `<li class="${state}"><small>${label}</small><b>${i + 1}社目</b><small>${rule}</small></li>`;
  }).join('');
  return `<div class="dash run"><h2>${TITLE} / 連続潜入</h2><ol class="route">${cards}</ol>
    <p class="note">奥へ行くほど戦利品は大きくなります。欲張るか、持ち帰るか。</p></div>`;
}

export function stageDoneHtml(stage: number, gain: number, unbanked: number, trace: number): string {
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true"><h2>${stage + 1}社目を突破</h2><p class="score">+${gain}</p>
    <p>持ち出し中の戦利品 <b>${unbanked}</b></p><p class="note">追跡度 ${trace}% のうち ${heatFrom(trace)} が次に持ち越されます(掃除屋があれば0)。<br>ここで撤収すれば確定します。進んで失敗すると全部失います。</p>
    <div class="row">${btn('close', '', '次を見て決める', 'class="primary"')}</div></div></div>`;
}

export function runResultHtml(p: Player, progress: Progress, paid: number): string {
  const lost = progress.failed;
  const title = lost ? '潜入失敗' : progress.cleared >= STAGES ? '全社突破' : '撤収成功';
  const reward = lost ? '持ち出し中の戦利品は、すべて失われました。' : paid ? `資金 +${paid} と経験値を受け取りました。` : `今日の報酬は${REWARDS_PER_DAY}回分受け取り済みです。記録は残ります。`;
  return `<div class="overlay ${lost ? 'breach' : ''}"><div class="dialog" role="dialog" aria-modal="true"><h2>${title}</h2>
    <p class="score">${lost ? 0 : progress.unbanked}</p><p>${progress.cleared}社突破 ・ ${reward}</p>${record(p)}
    <div class="row">${btn('op-start', '', 'もう一度挑む', 'class="primary"')}${btn('share', '', '結果をコピー')}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

export const shareRun = (progress: Progress) =>
  `${TITLE} 連続潜入: ${progress.cleared}/${STAGES}社突破 ・ 戦利品 ${progress.failed ? 0 : progress.unbanked} ・ 能力 ${progress.perks.map((id) => PERKS[id].name).join('、') || 'なし'}`;

/** 潜入中の操作を1つ記録する */
export function recordAction(run: Run, actions: Action[]): void {
  run.stages[run.stages.length - 1].actions = actions;
  saveRun(run);
}
