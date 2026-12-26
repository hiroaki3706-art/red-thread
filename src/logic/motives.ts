import { t } from '../i18n';

/** 決め手を暴いた時に聞ける自白。{victim} は被害者名に置き換える */
export const CONFESSIONS: readonly string[] = [
  t('「{victim}は、父の会社を奪った男たちと手を組んでいた。十年、この夜を待っていた。」', '"{victim} helped the men who stole my father\'s company. I waited ten years for tonight."'),
  t('「{victim}に秘密を握られていた。払っても払っても、終わりはなかった。」', '"{victim} knew my secret. I paid and paid, and it never ended."'),
  t('「私の研究を、{victim}は自分の名前で発表した。全部、私のものだったのに。」', '"{victim} published my work under their own name. It was all mine."'),
  t('「妹は{victim}のせいで姿を消した。誰も罰しないなら、私がやるしかなかった。」', '"My sister vanished because of {victim}. No one would punish them, so I did."'),
  t('「遺言が書き換えられる前に、止めなければならなかったんだ。」', '"I had to act before the will was rewritten."'),
  t('「{victim}は笑ったんだ。お前の代わりはいくらでもいる、と。」', '"{victim} laughed and told me I was easy to replace."'),
  t('「贋作のことが明るみに出れば、私は終わりだった。{victim}は黙ってくれなかった。」', '"If the forgery came out, I was finished. {victim} refused to stay quiet."'),
  t('「愛していたんだ。それなのに{victim}は、すべて遊びだったと言った。」', '"I loved them. Then {victim} told me it had all been a game."'),
];
