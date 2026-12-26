import { t } from '../i18n';

type Voice = (time: string, room: string, crimeRoom: string) => string;

/** 無実の人の証言。言い方は違っても「その部屋にいた・現場には行っていない」は同じ */
export const INNOCENT_VOICES: readonly Voice[] = [
  (tm, r, cr) => t(`「${tm}頃は${r}にいたよ。物音も聞いていないし、${cr}の方には行っていない。」`, `"I was in the ${r} around ${tm}. Heard nothing, never went toward the ${cr}."`),
  (tm, r, cr) => t(`「${r}でうたた寝してしまって…${tm}はまだそこに。${cr}？ 近寄ってもいません。」`, `"I dozed off in the ${r}… I was still there at ${tm}. The ${cr}? I never went near it."`),
  (tm, r, cr) => t(`「疑うのか？ ${tm}なら${r}だ。${cr}には一歩も入っていない。」`, `"You suspect me? At ${tm} I was in the ${r}. I did not set foot in the ${cr}."`),
  (tm, r, cr) => t(`「${tm}は${r}で手紙を書いていました。${cr}の方へは、今夜一度も…。」`, `"At ${tm} I was writing a letter in the ${r}. I have not been near the ${cr} all night…"`),
  (tm, r, cr) => t(`「ええと、${tm}でしょう？ ${r}で時間を潰してたわ。${cr}なんて用がないもの。」`, `"Um, ${tm}? I was killing time in the ${r}. I had no business in the ${cr}."`),
  (tm, r, cr) => t(`「記憶は確かです。${tm}、私は${r}におりました。${cr}には参っておりません。」`, `"My memory is clear. At ${tm} I was in the ${r}. I did not go to the ${cr}."`),
];
