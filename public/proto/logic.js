// 試作版「赤い糸：立件」のルール。画面に依存しない。
export const SIZE = 5;
export const MIN_LEN = 3;
export const MAX_LEN = 6;
export const HANDS = 4;
export const SWAPS = 2;
export const TARGETS = [180, 350, 600, 1000, 1600, 2500, 3800, 5500];

export const PEOPLE = 4;
export const PLACES = ['🍷', '📚', '🌿', '🎹'];

export const TOOLS = {
  clock: { name: '懐中時計', icon: '🕰️', desc: '時系列の倍率が ×2 → ×4' },
  photo: { name: '身辺写真', icon: '📸', desc: '同一人物の倍率が ×2 → ×4' },
  map: { name: '館の見取り図', icon: '🗺️', desc: '同じ現場の倍率が ×2 → ×4' },
  wild: { name: '二重の糸', icon: '🧶', desc: '1本の糸につき1か所、何も一致しなくてもつなげる' },
  long: { name: '長い糸巻き', icon: '🪡', desc: '糸を8枚まで伸ばせる' },
  notebook: { name: '古い手帳', icon: '📓', desc: '5枚以上の糸は倍率 +3' },
  partner: { name: '相棒', icon: '🤝', desc: '糸を引ける回数 +1' },
  night: { name: '夜の聞き込み', icon: '🌙', desc: '7時以降のカードは点が2倍' },
};

export const randomCard = (rand = Math.random) => ({
  who: Math.floor(rand() * PEOPLE),
  where: Math.floor(rand() * PLACES.length),
  time: 1 + Math.floor(rand() * 9),
});

export const newBoard = (rand) => Array.from({ length: SIZE * SIZE }, () => randomCard(rand));

export const maxLen = (tools) => (tools.includes('long') ? 8 : MAX_LEN);

export const adjacent = (a, b) =>
  a !== b &&
  Math.abs((a % SIZE) - (b % SIZE)) <= 1 &&
  Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) <= 1;

const matches = (a, b) => a.who === b.who || a.where === b.where;

const wildUsed = (board, path) =>
  path.slice(1).filter((cell, i) => !matches(board[path[i]], board[cell])).length;

export function canExtend(board, path, next, tools) {
  if (path.length === 0) return true;
  const last = path[path.length - 1];
  if (path.length >= maxLen(tools) || path.includes(next) || !adjacent(last, next)) return false;
  if (matches(board[last], board[next])) return true;
  return tools.includes('wild') && wildUsed(board, path) === 0;
}

export function score(board, path, tools) {
  const cards = path.map((i) => board[i]);
  const points = cards.reduce((n, c) => n + (tools.includes('night') && c.time >= 7 ? c.time * 2 : c.time), 0);
  let mult = Math.max(0, cards.length - 1);
  const combos = [];
  if (cards.length >= MIN_LEN) {
    if (cards.length >= 5 && tools.includes('notebook')) mult += 3;
    const apply = (ok, name, tool) => {
      if (!ok) return;
      const x = tools.includes(tool) ? 4 : 2;
      mult *= x;
      combos.push(`${name} ×${x}`);
    };
    apply(cards.every((c, i) => i === 0 || c.time > cards[i - 1].time), '時系列', 'clock');
    apply(cards.every((c) => c.who === cards[0].who), '同一人物', 'photo');
    apply(cards.every((c) => c.where === cards[0].where), '同じ現場', 'map');
  }
  return { points, mult, total: points * mult, combos };
}

/** 使ったカードを抜き、上のカードを落として新しいカードを補充する */
export function collapse(board, path, rand) {
  const used = new Set(path);
  const next = [...board];
  for (let x = 0; x < SIZE; x++) {
    const column = [];
    for (let y = 0; y < SIZE; y++) if (!used.has(y * SIZE + x)) column.push(board[y * SIZE + x]);
    while (column.length < SIZE) column.unshift({ ...randomCard(rand), fresh: true });
    column.forEach((c, y) => (next[y * SIZE + x] = c));
  }
  return next;
}
