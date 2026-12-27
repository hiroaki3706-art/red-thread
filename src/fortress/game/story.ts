// ストーリー: 小さなセキュリティ会社の新人として、依頼をこなす全6章。
// 攻める章は「依頼主の許可を得た侵入テスト」。守る章は緊急対応。登場人物と会社はすべて架空。
import { createBattle, emptyDefense, resultOf, simulate, type Action, type Battle, type Defense, type Tools } from './battle';
import { TOOL_IDS } from './content';
import type { Grade } from './incident';

export interface Chapter {
  title: string;
  from: string;
  mail: string[];
  goal: string;
  seed: number;
  kind: 'hack' | 'defend';
  defense: Defense;
  tools: Tools;
  reward: { coins: number; xp: number };
  /** クリア後に届く返信 */
  after: string;
  /** 攻める章の合格条件 */
  check?: (b: Battle) => boolean;
  /** 守る章で合格になる評価 */
  grades?: Grade[];
  /** 守る章: 手を打つまで攻撃が待つ */
  practice?: boolean;
}

type Changes = { patch?: Partial<Defense['patch']>; password?: Partial<Defense['password']>; controls?: Partial<Defense['controls']> };
const guard = (c: Changes): Defense => {
  const d = emptyDefense();
  Object.assign(d.patch, c.patch);
  Object.assign(d.password, c.password);
  Object.assign(d.controls, c.controls);
  return d;
};
const kit = (level: number): Tools => Object.fromEntries(TOOL_IDS.map((t) => [t, t === 'stealth' ? 1 : level])) as Tools;

export const SENIOR = '霧島(先輩)';

export const CHAPTERS: Chapter[] = [
  {
    title: '第1章 初出勤', from: SENIOR, kind: 'hack', seed: 3, defense: guard({}), tools: kit(2), reward: { coins: 300, xp: 100 },
    mail: ['ヨアケ・セキュリティへようこそ。さっそく仕事です。', '商社の依頼主から「うちが本当に狙えるのか試してほしい」と正式な依頼が来ました。許可された範囲だけを調べます。', 'ファイルサーバーの社内文書を持ち出せたら、危ない証拠になります。まずは公開されている機器をスキャンしてみて。'],
    goal: 'ファイルサーバーの文書を持ち出す', check: (b) => b.taken.includes('file'),
    after: '初仕事おつかれさま。依頼主は青ざめていました。これで対策の予算が通るはずです。',
  },
  {
    title: '第2章 深夜の呼び出し', from: SENIOR, kind: 'defend', practice: true, seed: 6, tools: kit(2), reward: { coins: 400, xp: 120 },
    defense: guard({ patch: { web: 1 }, password: { admin: 1, db: 1 }, controls: { ids: 2 } }),
    mail: ['起こしてごめん。第1章の商社に、今度は本物の侵入者が来ています。', '落ち着いて。手を打つまで相手は待ってくれる練習ではないけれど、今回は私が横で助言します。', '顧客データベースだけは絶対に守って。'],
    goal: '情報を一つも持ち出させず、守り切る(評価A以上)', grades: ['S', 'A'],
    after: '守れた。ログに残っていた署名は「灰色」。最近あちこちで名前を聞く相手です。',
  },
  {
    title: '第3章 病院からの依頼', from: 'こだま総合病院 情報室', kind: 'hack', seed: 22, tools: kit(2), reward: { coins: 500, xp: 150 },
    defense: guard({ patch: { web: 2, mail: 2 }, password: { admin: 2 }, controls: { mailfilter: 2 } }),
    mail: ['保守業者が使っている回線が心配です。外部からカルテまで届くかを調べてください。', '患者さんの情報は本物を使わないでください。テスト用のデータを置いてあります。'],
    goal: '電子カルテのデータを持ち出し、追跡されずに終える', check: (b) => b.taken.includes('db'),
    after: '保守回線からカルテまで届くとは思いませんでした。すぐに多要素認証を入れます。',
  },
  {
    title: '第4章 カルテを守れ', from: 'こだま総合病院 情報室', kind: 'defend', practice: true, seed: 22, tools: kit(2), reward: { coins: 600, xp: 180 },
    defense: guard({ patch: { web: 2, mail: 1 }, password: { admin: 1, db: 1 }, controls: { ids: 2, mfa: 1 } }),
    mail: ['対策の工事中に「灰色」が来ました。カルテが抜かれたら診療が止まります。', '回線を抜きすぎると現場が困ります。できるだけ業務を止めずに守ってください。'],
    goal: '業務を大きく止めず、情報も漏らさない(評価A以上)', grades: ['S', 'A'],
    after: '診療は一度も止まりませんでした。灰色の次の狙いは、取引のある工場のようです。',
  },
  {
    title: '第5章 工場の抜け道', from: 'さくら野製作所 社長', kind: 'hack', seed: 32, tools: kit(2), reward: { coins: 700, xp: 200 },
    defense: guard({ patch: { web: 2, vpn: 2, db: 2 }, password: { web: 2, db: 2, admin: 2 }, controls: { waf: 2, mfa: 1, ids: 1 } }),
    mail: ['灰色が来る前に、設計図まで届く抜け道を見つけてほしい。', '未公開の弱点(ゼロデイ)は使わずに、今ある穴だけで証明してくれ。'],
    goal: 'ゼロデイを使わずに、設計図データベースを持ち出す', check: (b) => b.taken.includes('db') && b.zerodays === createBattle(b.defense, b.tools, b.seed).zerodays,
    after: '社員あての偽メール一通で設計図まで行くのか。全員に研修を受けさせる。',
  },
  {
    title: '最終章 灰色', from: '灰色', kind: 'defend', seed: 32, tools: kit(3), reward: { coins: 1500, xp: 400 },
    defense: guard({ patch: { web: 2, vpn: 1 }, password: { admin: 2, db: 2 }, controls: { ids: 2, edr: 2, mailfilter: 2 } }),
    mail: ['ずいぶん邪魔をしてくれたね。今夜、設計図をもらう。', '(霧島より追記) 今度は相手を待たせられません。時間との勝負です。'],
    goal: '情報を一つも持ち出させず、設計図を守り切る(評価A以上)', grades: ['S', 'A'],
    after: '灰色の通信記録を警察に渡しました。あなたはもう立派な守り手です。',
  },
];

/** 攻める章: 操作の列を最初から実行し直して、合格かを確かめる(サーバーでも同じ計算) */
export function storyClears(chapter: Chapter, actions: Action[]): boolean {
  const b = simulate(chapter.defense, chapter.tools, actions, chapter.seed);
  return Boolean(chapter.check?.(b)) && !resultOf(b).caught;
}
