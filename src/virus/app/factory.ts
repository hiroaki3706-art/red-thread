// 画面の中身を作る。
import { generate } from '../daily/generate';
import { loadDaily, today } from '../daily/record';
import { decodeDesign, encodeDesign, type Design } from '../maker/code';
import { buildCustom, decodeCustom, encodeCustom, type Custom } from '../maker/custom';
import { type MatchKind, type Role } from '../online/match';
import { initialState } from '../rules';
import { ALL_STAGES } from '../stages';
import { type Stage } from '../types';
import { type DailyInfo, type OnlineInfo, type Reached, type Tab, type View } from '../views';
import { DONE_KEYS, COUNTS, read, reached } from './progress';
import { ctx } from './state';
import { clearPopups } from './effects';

// ---- 画面の中身を作る ----

export const blankView = () => ({
  tab: 'procs' as Tab, selected: null, showHidden: false, hintsShown: 0, marks: new Set<string>(), checked: new Set<string>(),
  message: '', voice: '', overlay: 'greeting' as View['overlay'], timers: {}, elapsed: 0, console: [] as string[],
});

const viewOf = (stage: Stage, extra: Partial<View> = {}): View => ({
  ...blankView(), stage, daily: null, online: null, maker: null, windows: ['procs'], positions: {}, index: -1, reached, state: initialState(stage), ...extra,
});

export const chapterView = (index: number): View => viewOf(ALL_STAGES[index], { index });

/** seed を渡すと練習問題、省くと本日の問題 */
export function dailyView(seed?: number): View {
  const day = today();
  const practice = seed !== undefined;
  const { stage, par, solution } = generate(seed ?? day.seed, practice ? '練習問題' : `本日の感染 ${day.key}`);
  const record = loadDaily(day.key);
  const daily: DailyInfo = {
    practice, par, solution, number: day.number, streak: record.streak, cleared: record.cleared,
    fails: practice ? 0 : record.fails, shared: '', peeked: false,
  };
  return viewOf(stage, { daily });
}

function makerView(design: Design, testing: boolean): View {
  const { stage } = generate(design.seed, design.title || '名もなき感染', { parts: design.parts, decoys: design.decoys, live: design.live });
  const custom: Stage = {
    ...stage,
    brief: '誰かが作った感染です。正規ファイル一覧と照らし合わせて、すべて追い出してください。',
    greeting: design.greeting || stage.greeting,
    clear: '駆除完了。',
  };
  return viewOf(custom, { maker: { design, testing, code: encodeDesign(design), shared: '' } });
}

function onlineInfo(kind: MatchKind, host: boolean, role: Role | null): OnlineInfo {
  return { kind, host, role, chat: [], startedAt: Date.now(), myMs: null, error: '' };
}

export const coopView = (host: boolean, seed: number, role: Role | null): View =>
  viewOf(generate(seed, '協力ミッション').stage, { online: onlineInfo('coop', host, role) });

export function customView(custom: Custom, testing: boolean): View {
  return viewOf(buildCustom(custom), { maker: { design: null, testing, code: encodeCustom(custom), shared: '' } });
}

/** 配られたコードは、今の形式（自作）か、以前の形式（仕掛けを選ぶ）のどちらか */
export function sharedView(code: string): View | null {
  const custom = decodeCustom(code);
  if (custom) return customView(custom, false);
  const design = decodeDesign(code);
  return design ? makerView(design, false) : null;
}

export function show(view: View): void {
  clearPopups();
  ctx.screen = { name: 'game', view };
}

export function homeInfo(notice: string) {
  const day = today();
  const record = loadDaily(day.key);
  const done = (mode: keyof Reached) => ({ done: read(DONE_KEYS[mode]) ? COUNTS[mode] : reached[mode], total: COUNTS[mode] });
  return { number: day.number, streak: record.streak, cleared: record.cleared, easy: done('easy'), hard: done('hard'), profile: ctx.profile, notice };
}
