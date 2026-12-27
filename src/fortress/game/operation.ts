// 連続潜入: 5社を続けて攻める。戦利品は撤収するまで確定せず、失敗すると全部失う。
// 会社も能力の候補も番号(seed)から決まるので、サーバーが操作列から計算し直せる。
import { createRng, shuffled } from '../../logic/rules';
import { act, createBattle, resultOf, type Action, type Battle, type Defense, type Mods } from './battle';
import { CONTROL_IDS, REAL_HOSTS, TOOL_IDS, type ControlId } from './content';
import { RANKED_TOOLS } from './ranked';
import { worldOf } from './world';

export const STAGES = 5;
/** 能力の候補の数 */
const OFFER = 3;
/** 社ごとの守りの点と、全データを奪った時の戦利品 */
const BUDGET = [6, 10, 14, 18, 22];
const LOOT = [120, 200, 320, 500, 800];
/** 静かに抜けた時と、5社すべて抜けた時の割り増し */
export const QUIET_BONUS = 1.25;
export const CLEAR_BONUS = 1.5;
export const QUIET_LINE = 50;
/** 次の会社に持ち越す追跡度の割合 */
const HEAT_RATE = 0.3;
export const REWARDS_PER_DAY = 3;
export const XP_PER_STAGE = 60;

/** どの会社にも、入口からファイルサーバーまでの道が残るようにする上限 */
const CAPS: Partial<Record<ControlId, number>> = { edr: 1, mfa: 2, ids: 2, dlp: 1, honeypot: 2 };

export const PERK_IDS = ['shadow', 'insider', 'zeroday', 'keyring', 'analyst', 'cleaner', 'decoy', 'blind', 'greed'] as const;
export type PerkId = (typeof PERK_IDS)[number];
export const PERKS: Record<PerkId, { name: string; text: string }> = {
  shadow: { name: '影の足跡', text: '追跡の増え方が25%少なくなる' },
  insider: { name: '内通者', text: 'どの会社も、社員PCに侵入した状態で始まる' },
  zeroday: { name: 'ゼロデイの仕入れ', text: 'ゼロデイを毎回1回多く使える' },
  keyring: { name: '盗んだ鍵束', text: 'ファイルサーバーの認証情報を持って始まる' },
  analyst: { name: '解析官', text: '読み解きの外れの選択肢が2つ減る' },
  cleaner: { name: '掃除屋', text: '追跡度を次の会社に持ち越さない' },
  decoy: { name: '身代わり回線', text: '追跡されても、1社につき1回だけ追跡度60で踏みとどまる' },
  blind: { name: '監視つぶし', text: '相手の侵入検知(IDS)が働かなくなる' },
  greed: { name: '強欲', text: '戦利品が50%増える。追跡も15%速くなる' },
};

export const RULE_IDS = ['calm', 'clock', 'blackout', 'jackpot', 'hair'] as const;
export type RuleId = (typeof RULE_IDS)[number];
export const CLOCK_LIMIT = 14;
export const RULES: Record<RuleId, { name: string; text: string; loot: number }> = {
  calm: { name: '通常の警備', text: '特別なルールはありません。', loot: 1 },
  clock: { name: '当直の交代', text: `${CLOCK_LIMIT}手以内に終わらせる必要があります。戦利品1.3倍。`, loot: 1.3 },
  blackout: { name: '診断不可', text: '脆弱性診断が使えません。戦利品1.3倍。', loot: 1.3 },
  jackpot: { name: '決算前夜', text: '顧客データベースまで奪うと戦利品2倍。', loot: 1 },
  hair: { name: '厳戒態勢', text: '追跡が25%速くなります。戦利品1.6倍。', loot: 1.6 },
};

export interface StageLog { perk: PerkId; actions: Action[] }

const rng = (seed: number, stage: number, salt: number) => createRng((seed + stage * 7919 + salt * 104729) >>> 0);
const stageSeed = (seed: number, stage: number) => Math.floor(rng(seed, stage, 1)() * 2 ** 31);

export function ruleOf(seed: number, stage: number): RuleId {
  if (stage === 0) return 'calm';
  return shuffled(RULE_IDS.filter((r) => r !== 'calm'), rng(seed, 0, 2))[stage - 1];
}

export function defenseOf(seed: number, stage: number): Defense {
  const random = rng(seed, stage, 3);
  // 偽メールかWebの、どちらかの入口は必ず甘くする(工場はWebからだと遠回りなので偽メール)
  const mailOpen = worldOf(stageSeed(seed, stage)).kind === '工場' || random() < 0.5;
  const slots = [
    ...REAL_HOSTS.flatMap((h) => [
      { group: 'patch' as const, key: h, max: h === 'web' && !mailOpen ? 1 : 3 },
      { group: 'password' as const, key: h, max: 3 },
    ]),
    ...CONTROL_IDS.map((c) => ({ group: 'controls' as const, key: c, max: c === 'mailfilter' && mailOpen ? 1 : CAPS[c] ?? 3 })),
  ];
  const defense: Defense = {
    patch: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Defense['patch'],
    password: Object.fromEntries(REAL_HOSTS.map((h) => [h, 0])) as Defense['password'],
    controls: Object.fromEntries(CONTROL_IDS.map((c) => [c, 0])) as Defense['controls'],
  };
  for (let used = 0; used < BUDGET[stage];) {
    const slot = slots[Math.floor(random() * slots.length)];
    const values = defense[slot.group] as Record<string, number>;
    if (values[slot.key] >= slot.max) continue;
    values[slot.key]++;
    used++;
  }
  return defense;
}

export function offerOf(seed: number, stage: number, owned: PerkId[]): PerkId[] {
  return shuffled(PERK_IDS.filter((p) => !owned.includes(p)), rng(seed, stage, 4)).slice(0, OFFER);
}

/** その社に入る時の盤面 */
export function stageBattle(seed: number, stage: number, perks: PerkId[], heat: number, level: number): Battle {
  const has = (p: PerkId) => perks.includes(p);
  const rule = ruleOf(seed, stage);
  const defense = defenseOf(seed, stage);
  if (has('blind')) defense.controls.ids = 0;
  const mods: Mods = {
    noise: (has('shadow') ? 0.75 : 1) * (has('greed') ? 1.15 : 1) * (rule === 'hair' ? 1.25 : 1),
    optionCut: has('analyst') ? 2 : 0,
    zerodays: has('zeroday') ? 1 : 0,
    failsafe: has('decoy'),
    limit: rule === 'clock' ? CLOCK_LIMIT : undefined,
    noDiagnosis: rule === 'blackout',
  };
  const tools = Object.fromEntries(TOOL_IDS.map((t) => [t, RANKED_TOOLS[t]])) as typeof RANKED_TOOLS;
  const b = createBattle(defense, tools, stageSeed(seed, stage), { level, mods });
  b.trace = has('cleaner') ? 0 : heat;
  if (has('insider')) {
    b.access.pc = 1;
    b.scanned.push('pc');
  }
  if (has('keyring')) b.creds.push('file');
  return b;
}

/** その社の戦利品。持ち出せた情報がなければ0 */
export function haulOf(b: Battle, stage: number, rule: RuleId, perks: PerkId[]): number {
  const r = resultOf(b);
  if (r.caught || !r.percent) return 0;
  const ruleRate = rule === 'jackpot' && b.taken.includes('db') ? 2 : RULES[rule].loot;
  const rate = ruleRate * (r.trace < QUIET_LINE ? QUIET_BONUS : 1) * (perks.includes('greed') ? 1.5 : 1);
  return Math.round(LOOT[stage] * r.looted * rate);
}

export interface Progress {
  /** 抜けた社の数 */
  cleared: number;
  /** まだ確定していない戦利品 */
  unbanked: number;
  heat: number;
  perks: PerkId[];
  failed: boolean;
}

export const heatFrom = (trace: number) => Math.floor(trace * HEAT_RATE);
export const freshProgress = (): Progress => ({ cleared: 0, unbanked: 0, heat: 0, perks: [], failed: false });

/** 終わった社の盤面を、進み具合に反映する */
export function advance(seed: number, at: Progress, perk: PerkId, battle: Battle): Progress {
  const perks = [...at.perks, perk];
  const haul = haulOf(battle, at.cleared, ruleOf(seed, at.cleared), perks);
  if (!haul) return { ...at, perks, unbanked: 0, failed: true };
  const cleared = at.cleared + 1;
  const total = at.unbanked + haul;
  return { cleared, perks, failed: false, heat: heatFrom(battle.trace), unbanked: cleared === STAGES ? Math.round(total * CLEAR_BONUS) : total };
}

/** 記録全体を計算し直す。候補にない能力や、失敗の後の続きがあれば null */
export function replayRun(seed: number, level: number, stages: StageLog[]): Progress | null {
  let at = freshProgress();
  for (const { perk, actions } of stages) {
    if (at.failed || at.cleared >= STAGES || !offerOf(seed, at.cleared, at.perks).includes(perk)) return null;
    const start = stageBattle(seed, at.cleared, [...at.perks, perk], at.heat, level);
    for (const action of actions) act(start, action);
    at = advance(seed, at, perk, start);
  }
  return at;
}
