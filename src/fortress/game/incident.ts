// 緊急対応: 自社が攻撃されている最中に、ログを読んで手を打つ。
import { act, createBattle, type Action, type ActionId, type Battle, type Defense, type Tools } from './battle';
import { INTERNET_FACING, type HostId } from './content';
import { solveFrom } from './solver';

export const RESPONSES = {
  inspect: { name: '調査する', role: '乗っ取られているか確かめる', impact: 0 },
  clean: { name: '駆除する', role: '侵入者を追い出す。穴が残っていればまた来る', impact: 10 },
  isolate: { name: '隔離する', role: '回線を抜く。確実だが業務が止まる', impact: 25 },
  patch: { name: '緊急パッチ', role: '脆弱性の穴をふさぐ', impact: 5 },
  reset: { name: 'パスワード再設定', role: '盗まれた認証情報を無効にする', impact: 8 },
  block: { name: '攻撃元IPを遮断', role: '相手が回線を変えるまで止まる(2回まで)', impact: 0 },
} as const;
export type ResponseId = keyof typeof RESPONSES;
export const RESPONSE_IDS = Object.keys(RESPONSES) as ResponseId[];

export const MAX_TURNS = 16;
/** 業務影響がこれ以下ならS。DBを抜くだけ(50)のような止め方はBどまり */
const LIGHT_IMPACT = 30;
const HEAVY_IMPACT = 50;
export type Grade = 'S' | 'A' | 'B' | 'C';

export interface Incident {
  battle: Battle;
  turn: number;
  impact: number;
  blocks: number;
  stunned: number;
  idle: number;
  /** 乗っ取りを確認・推定できた機器 */
  known: Partial<Record<HostId, number>>;
  source: string;
  over: Grade | null;
  /** 攻撃者が考えている手順。守りが変わったら考え直す */
  plan: Action[] | null;
}

export interface LogLine { kind: 'info' | 'ok' | 'fail' | 'alert' | 'soc'; text: string }

export function startIncident(defense: Defense, tools: Tools, seed: number): Incident {
  const battle = createBattle(structuredClone(defense), tools, seed);
  battle.zerodays = 0;
  return { battle, turn: 0, impact: 0, blocks: 2, stunned: 0, idle: 0, known: {}, source: '198.51.100.23', over: null, plan: null };
}

const stamp = (turn: number) => `02:${String(13 + Math.floor((turn * 41) / 60)).padStart(2, '0')}:${String((turn * 41) % 60).padStart(2, '0')}`;
const SIGNS: Partial<Record<ActionId, string>> = {
  scan: '短時間に多数のポートへ接続', exploit: '不正な形式の要求のあと不審なプロセスが起動', crack: 'ログイン失敗が連続したのち成功', phish: '添付ファイルからスクリプトが実行',
  sqli: 'WebアプリがDBから大量の行を返した', privesc: '一般ユーザーが管理者権限を取得', creds: '認証情報の保管領域が読み出された', login: '深夜の管理者ログイン', exfil: '外部への大量送信',
};

function finishIfDone(i: Incident): void {
  const b = i.battle;
  if (b.taken.includes('db')) i.over = 'C';
  else if (i.turn >= MAX_TURNS || (i.idle >= 2 && !Object.values(b.access).some(Boolean))) i.over = b.taken.length || i.impact >= HEAVY_IMPACT ? 'B' : i.impact <= LIGHT_IMPACT ? 'S' : 'A';
}

/** 攻撃者が1手進める。守りが変わると、次の手を考え直す */
export function attackerTurn(i: Incident): LogLine[] {
  if (i.over) return [];
  i.turn++;
  const b = i.battle;
  const at = stamp(i.turn);
  if (i.stunned > 0) {
    i.stunned--;
    finishIfDone(i);
    return [{ kind: 'info', text: `${at} fw01 攻撃元からの通信が止まっています` }];
  }
  b.trace = 0;
  b.count = 0;
  i.plan ??= solveFrom(b);
  const move = i.plan.shift();
  if (!move) {
    i.plan = null;
    i.idle++;
    finishIfDone(i);
    return [{ kind: 'ok', text: `${at} fw01 DROP SRC=${i.source} 不正な接続を拒否(攻撃者は手詰まりの様子)` }];
  }
  i.idle = 0;
  act(b, move);
  const host = b.world.hosts[move.host];
  const watch = ['scan', 'exploit', 'crack', 'phish', 'sqli'].includes(move.type) ? b.defense.controls.ids : b.defense.controls.edr;
  // 外から直接届くのは公開区画と偽メールだけ。持ち出しは内から外へ出る
  const outside = move.type === 'phish' || (INTERNET_FACING.includes(move.host) && !b.access[move.host]);
  const route = move.type === 'exfil' ? `SRC=${host.ip} DST=${i.source} DPT=443` : `SRC=${outside ? i.source : '10.0.x.x(内部)'} DST=${host.ip} DPT=${move.type === 'phish' ? 25 : host.ports[0].split('/')[0]}`;
  const lines: LogLine[] = [{ kind: 'info', text: `${at} fw01 kernel: ACCEPT ${route}` }];
  if (watch > 0 || move.type === 'exfil') {
    lines.push({ kind: move.type === 'exfil' || move.type === 'privesc' ? 'alert' : 'soc', text: `${at} ${watch > 1 ? 'edr' : 'ids'} 警告: ${SIGNS[move.type]} host=${host.domain}` });
    if (watch > 1 && b.access[move.host]) i.known[move.host] = b.access[move.host];
  }
  if (move.type === 'exfil') i.known[move.host] = 2;
  finishIfDone(i);
  return lines;
}

/** 防御側の1手 */
export function respond(i: Incident, id: ResponseId, host: HostId): { error: string; lines: LogLine[] } {
  const no = (error: string) => ({ error, lines: [] });
  if (i.over) return no('対応は終了しました。');
  const b = i.battle;
  const h = b.world.hosts[host];
  const at = stamp(i.turn);
  const done = (kind: LogLine['kind'], text: string) => {
    if (id !== 'inspect' && id !== 'block') i.plan = null;
    i.impact += RESPONSES[id].impact * (host === 'db' || host === 'web' ? (id === 'isolate' ? 2 : 1) : 1);
    finishIfDone(i);
    return { error: '', lines: [{ kind, text: `${at} soc> ${text}` }] };
  };
  if (id !== 'block' && (!h || host === 'decoy' && !b.defense.controls.honeypot)) return no('その機器はありません。');
  if (id !== 'block' && b.isolated.includes(host)) return no('その機器は隔離済みです。');
  switch (id) {
    case 'inspect': {
      const level = b.access[host];
      i.known[host] = level;
      return done(level ? 'alert' : 'ok', level ? `${h.domain}: 不審なプロセスを発見(${level === 2 ? '管理者' : '一般'}権限が奪われています)` : `${h.domain}: 異常は見つかりません`);
    }
    case 'clean': {
      const had = b.access[host] > 0;
      b.access[host] = 0;
      i.known[host] = 0;
      return done(had ? 'ok' : 'info', had ? `${h.domain}: 侵入者のプロセスを駆除しました` : `${h.domain}: 駆除するものはありませんでした`);
    }
    case 'isolate':
      b.isolated.push(host);
      b.access[host] = 0;
      delete i.known[host];
      return done('ok', `${h.domain} をネットワークから切り離しました`);
    case 'patch':
      if (host === 'decoy') return no('その機器にはパッチがありません。');
      b.defense.patch[host] = 3;
      return done('ok', `${h.domain} に緊急パッチを適用しました`);
    case 'reset':
      if (host === 'decoy') return no('その機器にはアカウントがありません。');
      b.defense.password[host] = 3;
      b.creds = b.creds.filter((x) => x !== host);
      return done('ok', `${h.domain} の管理者パスワードを再設定しました`);
    case 'block':
      if (!i.blocks) return no('遮断はもう使えません。');
      i.blocks--;
      i.stunned = 2;
      {
        const old = i.source;
        i.source = i.blocks ? '203.0.113.199' : '192.0.2.77';
        return done('ok', `${old} を遮断しました`);
      }
  }
}
