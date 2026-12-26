import { generateCase } from '../caseGen';
import { TOTAL_CASES } from '../constants';
import { SUSPECT_POOL } from '../data';
import type { SuspectTemplate } from '../data';
import { t } from '../i18n';
import { createRng } from '../rng';

interface Trait {
  /** [当てはまる, 当てはまらない] の表示 */
  tags: readonly [string, string];
  clues: readonly [string, string];
}

export const TRAITS: readonly Trait[] = [
  {
    tags: [t('左利き', 'Left-handed'), t('右利き', 'Right-handed')],
    clues: [t('指示書の文字は、左手で書かれていた。', 'The written orders were penned left-handed.'), t('黒幕はペンを右手で持っていた。', 'The mastermind held the pen in their right hand.')],
  },
  {
    tags: [t('喫煙者', 'Smoker'), t('吸わない', 'Non-smoker')],
    clues: [t('密会の後には、煙草の匂いが残っていた。', 'The meeting place reeked of cigarettes afterwards.'), t('黒幕は煙草の煙を嫌がっていた。', 'The mastermind could not stand cigarette smoke.')],
  },
  {
    tags: [t('コーヒー党', 'Coffee'), t('紅茶党', 'Tea')],
    clues: [t('黒幕はいつもコーヒーを頼んだ。', 'The mastermind always ordered coffee.'), t('黒幕は紅茶しか口にしなかった。', 'The mastermind drank nothing but tea.')],
  },
  {
    tags: [t('腕時計あり', 'Wears a watch'), t('腕時計なし', 'No watch')],
    clues: [t('黒幕は何度も腕時計を確かめていた。', 'The mastermind kept checking a wristwatch.'), t('黒幕の手首には何も無かった。時刻は人に尋ねていた。', 'Their wrist was bare. They had to ask for the time.')],
  },
  {
    tags: [t('革靴', 'Leather shoes'), t('スニーカー', 'Sneakers')],
    clues: [t('去っていく足音は、硬い革靴のものだった。', 'The footsteps leaving were hard leather soles.'), t('黒幕は足音を立てないスニーカーを履いていた。', 'The mastermind wore silent sneakers.')],
  },
];

/** TRAITS の順に 1=当てはまる。全員が違う組み合わせになるようにする */
const PROFILES: Record<string, string> = {
  KR: '10110', KA: '01001', SK: '11010', MT: '00111', MS: '10001', IG: '01110',
  AM: '00010', DJ: '11101', SH: '01011', KL: '10100', MR: '00100', KM: '11011',
};

export const traitsOf = (initials: string): boolean[] => [...PROFILES[initials]].map((bit) => bit === '1');

/** 黒幕は事件番号で決まる。どの事件の犯人でもない人物から選ぶ */
export function mastermindOf(runSeed: number): SuspectTemplate {
  const culprits = new Set(
    Array.from({ length: TOTAL_CASES }, (_, i) => generateCase(i + 1, runSeed, []).suspects.find((s) => s.isCulprit)?.initials),
  );
  return createRng(runSeed + 4049).pick(SUSPECT_POOL.filter((s) => !culprits.has(s.initials)));
}

/** n番目（0始まり）の自白で分かる手がかりの特徴番号 */
export function clueTrait(runSeed: number, index: number): number {
  return createRng(runSeed + 977).shuffle(TRAITS.map((_, i) => i))[index];
}

export function clueText(runSeed: number, trait: number): string {
  const has = traitsOf(mastermindOf(runSeed).initials)[trait];
  return TRAITS[trait].clues[has ? 0 : 1];
}
