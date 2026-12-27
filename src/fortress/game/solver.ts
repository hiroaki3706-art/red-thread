// CPUの攻撃役。守りを知っている前提で、追跡されにくい手順を探す。
import { act, blocked, noiseOf, puzzleOf, resultOf, succeeds, createBattle, type Action, type ActionId, type Battle, type Defense, type Tools } from './battle';
import { HOST_IDS } from './content';

/** スキャンは必要になった時に自動で足すので、候補には入れない */
const MOVES: ActionId[] = ['exploit', 'crack', 'phish', 'sqli', 'privesc', 'creds', 'login', 'exfil', 'zeroday'];
const MAX_STATES = 3000;

const key = (b: Battle) => `${HOST_IDS.map((h) => b.access[h]).join('')}|${[...b.creds].sort()}|${[...b.taken].sort()}|${b.zerodays}|${[...b.isolated].sort()}|${b.reactions}`;
const clone = (b: Battle): Battle => ({
  ...b, access: { ...b.access }, scanned: [...b.scanned], diagnosed: [...b.diagnosed], creds: [...b.creds], taken: [...b.taken], encrypted: [...b.encrypted], isolated: [...b.isolated], alerted: [...b.alerted],
});

export function solve(defense: Defense, tools: Tools, zerodays?: number, seed = 1): Action[] {
  const start = createBattle(defense, tools, seed);
  start.zerodays = zerodays ?? start.zerodays;
  return solveFrom(start);
}

/** いまの状況から、持ち出せる割合が最大で、追跡度が最小の手順 */
export function solveFrom(start: Battle): Action[] {
  const queue: { b: Battle; path: Action[] }[] = [{ b: start, path: [] }];
  /** 同じ状況は、いちばん静かにたどり着いた手順だけを残す */
  const reached = new Map<string, number>([[key(start), start.trace]]);
  const scoreOf = (b: Battle) => resultOf(b).stars * 1000 + resultOf(b).percent - b.trace / 100;
  let best = { score: scoreOf(start), path: [] as Action[] };
  for (let n = 0; queue.length && n < MAX_STATES; n++) {
    let at = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].b.trace < queue[at].b.trace) at = i;
    const [{ b, path }] = queue.splice(at, 1);
    if ((reached.get(key(b)) ?? b.trace) < b.trace) continue;
    const r = resultOf(b);
    const score = scoreOf(b);
    if (score > best.score) best = { score, path };
    if (r.percent === 100) break;
    for (const host of HOST_IDS) {
      if (host === 'decoy') continue;
      for (const type of MOVES) {
        const next = clone(b);
        const added: Action[] = [];
        const scan: Action = { type: 'scan', host };
        if (type !== 'phish' && !next.access[host] && !blocked(next, scan)) {
          act(next, scan);
          added.push(scan);
        }
        const move: Action = { type, host };
        move.choice = puzzleOf(next, move)?.answer;
        if (blocked(next, move) || !succeeds(next, move) || next.trace + noiseOf(next, move) >= 100) continue;
        act(next, move);
        const k = key(next);
        if ((reached.get(k) ?? Infinity) <= next.trace) continue;
        reached.set(k, next.trace);
        queue.push({ b: next, path: [...path, ...added, move] });
      }
    }
  }
  return best.path;
}
