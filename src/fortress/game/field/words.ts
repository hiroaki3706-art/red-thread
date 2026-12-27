// 会社と人を作るための素材。すべて架空。
export const COMPANIES = [
  ['みなと精機', 'minato-seiki'], ['ひばり物産', 'hibari-trading'], ['青葉メディカル', 'aoba-medical'], ['つばめ運輸', 'tsubame-logi'],
  ['しらかば建設', 'shirakaba-build'], ['こはく食品', 'kohaku-foods'], ['あけぼの出版', 'akebono-press'], ['なぎさ観光', 'nagisa-travel'],
] as const;

export const SURNAMES = [
  ['佐藤', 'sato'], ['高橋', 'takahashi'], ['田中', 'tanaka'], ['伊藤', 'ito'], ['渡辺', 'watanabe'], ['中村', 'nakamura'],
  ['小林', 'kobayashi'], ['加藤', 'kato'], ['吉田', 'yoshida'], ['松本', 'matsumoto'], ['井上', 'inoue'], ['清水', 'shimizu'],
] as const;

export const GIVEN = ['美咲', '健太', '彩', '翔', '直子', '大輔', '真由', '亮', '千尋', '和也'] as const;
export const DEPTS = ['営業', '経理', '総務', '開発', '製造', '広報'] as const;

export const PETS = [['モカ', 'moka'], ['ソラ', 'sora'], ['レオ', 'leo'], ['ハナ', 'hana'], ['マロン', 'maron'], ['ココ', 'coco'], ['タロウ', 'taro'], ['ユズ', 'yuzu']] as const;

/** 趣味。偽メールの件名と、本人の投稿が対になる */
export const HOBBIES = [
  { word: 'golf', subject: '社内ゴルフコンペの組み合わせ表', post: '週末は打ちっぱなし。スコア100切りが目標。' },
  { word: 'live', subject: 'ライブチケット当選のお知らせ', post: '推しのツアー抽選、今回こそ当たってほしい…！' },
  { word: 'fishing', subject: '釣り船の予約キャンセル待ち', post: '朝4時起きで堤防。アジが3匹。' },
  { word: 'camp', subject: 'キャンプ場の予約確認', post: '新しいテントを買った。早く張りたい。' },
  { word: 'game', subject: 'ゲームの限定版 再入荷通知', post: '限定版の予約、また瞬殺だった。' },
] as const;

export type RuleKey = 'petBorn' | 'nameJoined' | 'petJoined' | 'nameBorn';
export const RULES: Record<RuleKey, string> = {
  petBorn: 'ペットの名前(ローマ字)＋生まれ年',
  nameJoined: '自分の苗字(ローマ字)＋入社年',
  petJoined: 'ペットの名前(ローマ字)＋入社年',
  nameBorn: '自分の苗字(ローマ字)＋生まれ年',
};
