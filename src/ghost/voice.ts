// ウイルスのセリフ。こちらの行動に反応して、画面の右側に話しかけてくる。
import type { Result, Stage } from '../virus/types';
import type { Action } from './session';

export type Scene = 'processes' | 'files' | 'startups' | 'net' | 'log' | 'words' | 'hidden' | 'hint' | 'undo' | 'idle';

const SCENES: Record<Exclude<Scene, 'idle'>, string> = {
  processes: 'そこに映っているのが全部だと、誰が言いました？',
  files: '人の持ち物を覗くんですね。',
  startups: '朝の支度の予定表です。勝手に書き換えないでください。',
  net: '誰と話していようと、私の自由でしょう。',
  log: '……それは読まないでほしかった。',
  words: 'お勉強ですか。熱心な管理者さん。',
  hidden: '見えないようにしておいたのに。',
  hint: '助けを呼びましたね。一人では無理ですか。',
  undo: '時間を戻しても、私は覚えていますよ。',
};

const IDLE = [
  '手が止まっていますよ。',
  '考えている間も、私は起きています。',
  '夜は長いですね。',
  '後ろは、確認しましたか？',
];

export const sceneLine = (scene: Scene, turn = 0): string => (scene === 'idle' ? IDLE[turn % IDLE.length] : SCENES[scene]);

const DELETED = ['それは、私の一部でした。', 'また一つ。痛くはありませんが、覚えておきます。', 'ずいぶん手際がいいですね。'];

/** 操作の結果に対する反応。黙っている時は null */
export function reaction(stage: Stage, action: Action, result: Result): string | null {
  if (result.outcome === 'destroyed') return '残念でした。……もう一度、遊びましょう。';
  if (result.outcome === 'revived') return stage.taunt;
  if (result.outcome === 'cleared') return null;
  if (action.type === 'suspend' && result.outcome === 'ok') return '眠らせるなんて。乱暴な人。';
  if (action.type === 'network' && result.outcome === 'ok') return result.state.online ? 'おかえりなさい、外の世界。' : '待って。外と話せない。';
  if (action.type === 'unlock') return result.outcome === 'ok' ? 'どうして、その番号を。' : '違います。私のことを何も分かっていない。';
  if (action.type === 'delete' && result.outcome === 'ok') return DELETED[result.state.deleted.length % DELETED.length];
  return null;
}
