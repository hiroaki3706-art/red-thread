import { APP_NAME } from './constants';
import type { Outcome, Rank, Stage } from './types';

export const OUTCOME_LABEL: Record<Outcome, string> = {
  cleared: '言い逃れ成功',
  timeout: '許されず時間切れ',
  enraged: '激怒で即終了',
  exposed: '嘘がバレて論破',
};

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** 公開先で開いているときだけ、遊べるURLをシェア文に足す */
export function withPlayUrl(text: string, pageUrl: string): string {
  const url = new URL(pageUrl);
  return LOCAL_HOSTS.includes(url.hostname) ? text : `${text}\n${url.origin}`;
}

export function buildShareText(stage: Stage, outcome: Outcome, rank: Rank, nickname: string, worstLie: string): string {
  return [
    `【${APP_NAME}】ステージ${stage.number}「${stage.title}」`,
    `${OUTCOME_LABEL[outcome]}／ランク${rank}`,
    `二つ名：${nickname}`,
    worstLie ? `一番ヤバかった嘘：「${worstLie}」` : '嘘はつかなかった',
    `#${APP_NAME}`,
  ].join('\n');
}
