// リーグと、公開ランキングで使う名前。
export const LEAGUES = [
  { color: '#b87333', name: 'ブロンズ', min: 0 }, { color: '#c0c8d4', name: 'シルバー', min: 100 }, { color: '#f2c14e', name: 'ゴールド', min: 250 },
  { color: '#5ad1c9', name: 'プラチナ', min: 450 }, { color: '#6cb6ff', name: 'ダイヤ', min: 700 }, { color: '#c99bff', name: 'マスター', min: 1000 },
] as const;

export const leagueOf = (trophies: number) => [...LEAGUES].reverse().find((l) => trophies >= l.min) ?? LEAGUES[0];

// 自由入力にすると不適切な名前が公開ランキングに載るので、組み合わせで作る
const FIRST = ['静かな', '青い', '夜更けの', '鉄壁の', '気まぐれな', '凍てつく', '疾風の', '眠らない', '隠密の', '紅の', '白銀の', '孤高の'];
const LAST = ['キツネ', 'フクロウ', 'オオカミ', 'ヤマネコ', 'カラス', 'クジラ', 'ハヤブサ', 'タヌキ', 'イルカ', 'ヒグマ', 'ツバメ', 'カメレオン'];

export const makeName = (random: () => number): string =>
  `${FIRST[Math.floor(random() * FIRST.length)]}${LAST[Math.floor(random() * LAST.length)]}${String(Math.floor(random() * 900) + 100)}`;
