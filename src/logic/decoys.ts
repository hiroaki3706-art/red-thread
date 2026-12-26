import { t } from '../i18n';
import type { Suspect } from '../types';
import type { CardDraft } from './patterns';

interface DecoyScene {
  suspect: Suspect;
  room: string;
  victim: string;
}

const card = (s: DecoyScene, title: string, body: string): CardDraft => ({
  kind: 'evidence',
  title,
  body,
  timestamp: '',
  suspectIds: [s.suspect.id],
  isLie: false,
  claims: [],
});

/**
 * 怪しく見えるが、どの証言とも両立するカード。
 * 事実の主張を持たせないことで、偶然の食い違いを防ぐ。
 */
export const DECOY_PATTERNS: ((s: DecoyScene) => CardDraft)[] = [
  (s) => card(s, t('指紋の残ったグラス', 'A glass with prints'), t(`${s.room}のグラスから${s.suspect.name}の指紋。夕食の時間帯に付いたものとみられる。`, `A glass in the ${s.room} carries the prints of ${s.suspect.name}, most likely from dinner.`)),
  (s) => card(s, t('落とし物の記録', 'Lost property'), t(`${s.suspect.name}のハンカチが${s.room}で見つかった。いつ落としたのかは分からない。`, `A handkerchief of ${s.suspect.name} turned up in the ${s.room}. Nobody knows when it was dropped.`)),
  (s) => card(s, t('被害者の走り書き', "The victim's scribble"), t(`${s.victim}の手帳に「${s.suspect.name}、金の件」。日付は書かれていない。`, `In the notebook of ${s.victim}: "${s.suspect.name} — the money." No date.`)),
  (s) => card(s, t('立ち聞きの噂', 'An overheard rumour'), t(`夕方、${s.suspect.name}が電話で誰かと口論していたらしい。相手は不明。`, `That evening ${s.suspect.name} was reportedly arguing on the phone. With whom is unknown.`)),
  (s) => card(s, t('昼間の目撃談', 'Seen in the daytime'), t(`昼過ぎ、${s.suspect.name}が${s.room}の場所を人に尋ねていた。`, `After lunch, ${s.suspect.name} asked someone the way to the ${s.room}.`)),
];
