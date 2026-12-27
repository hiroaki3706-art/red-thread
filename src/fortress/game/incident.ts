// 緊急対応: 自社が攻撃されている最中に、ログを読んで手を打つ。
import { ACTIONS, act, createBattle, succeeds, type Action, type ActionId, type Battle, type Defense, type Tools } from './battle';
import { INTERNET_FACING, type HostId } from './content';
import { solveFrom } from './solver';

export const RESPONSES = {
  inspect: { name: '調査する', role: '乗っ取られているか確かめる', impact: 0 },
  clean: { name: '駆除する', role: '侵入者を追い出す。穴が残っていればまた来る', impact: 10 },
  isolate: { name: '隔離する', role: '回線を抜く。確実だが業務が止まる', impact: 25 },
  patch: { name: '緊急パッチ', role: '穴をふさぐ。場所に応じてWAF・メール遮断・端末監視も入れる', impact: 5 },
  reset: { name: 'パスワード再設定', role: '盗まれた認証情報を無効にする', impact: 8 },
  restore: { name: '回線を戻す', role: '隔離を解除して業務を再開する', impact: 0 },
  block: { name: '攻撃元IPを遮断', role: '相手が回線を変えるまで止まる(2回まで)', impact: 0 },
} as const;
export type ResponseId = keyof typeof RESPONSES;
export const RESPONSE_IDS = Object.keys(RESPONSES) as ResponseId[];

export const MAX_TURNS = 16;
/** 隔離し続けると、この損害で業務が持たなくなる */
export const MAX_DOWNTIME = 60;
/** 停止の損害がこれを超えると、守り切っても評価はB */
const HALT_DOWNTIME = 36;
/** 隔離せず、業務影響がこれ以下ならS */
const LIGHT_IMPACT = 45;
/** 隔離したままにすると、1手ごとに増える損害 */
export const downtimeOf = (host: HostId): number => (host === 'db' || host === 'web' ? 12 : 5);
export type Grade = 'S' | 'A' | 'B' | 'C';

export interface Incident {
  battle: Battle;
  turn: number;
  impact: number;
  /** 隔離で業務が止まっていた分の損害 */
  downtime: number;
  blocks: number;
  stunned: number;
  idle: number;
  /** 乗っ取りを確認・推定できた機器 */
  known: Partial<Record<HostId, number>>;
  source: string;
  over: Grade | null;
  /** 攻撃者が考えている手順。守りが変わったら考え直す */
  plan: Action[] | null;
  /** 通信ログに最後に現れた機器。守る側にも見える */
  last: { host: HostId; turn: number } | null;
  /** 調査した機器と、その時の経過 */
  checked: Partial<Record<HostId, number>>;
  /** 駆除した回数。何度も入られるなら、パスワードを疑う */
  cleaned: Partial<Record<HostId, number>>;
  /** 終了後の報告書に使う、攻撃者の実際の手順 */
  history: { turn: number; type: ActionId; host: HostId; ok: boolean }[];
}

export interface LogLine { kind: 'info' | 'ok' | 'fail' | 'alert' | 'soc'; text: string }

export function startIncident(defense: Defense, tools: Tools, seed: number): Incident {
  const battle = createBattle(structuredClone(defense), tools, seed, { reacts: false });
  battle.zerodays = 0;
  return { battle, turn: 0, impact: 0, downtime: 0, blocks: 2, stunned: 0, idle: 0, known: {}, source: '198.51.100.23', over: null, plan: null, last: null, checked: {}, cleaned: {}, history: [] };
}

const stamp = (turn: number) => `02:${String(13 + Math.floor((turn * 41) / 60)).padStart(2, '0')}:${String((turn * 41) % 60).padStart(2, '0')}`;
const SIGNS: Partial<Record<ActionId, string>> = {
  scan: '短時間に多数のポートへ接続', exploit: '不正な形式の要求のあと不審なプロセスが起動', crack: 'ログイン失敗が連続したのち成功', phish: '添付ファイルからスクリプトが実行',
  sqli: 'WebアプリがDBから大量の行を返した', privesc: '一般ユーザーが管理者権限を取得', creds: '認証情報の保管領域が読み出された', login: '深夜の管理者ログイン', exfil: '外部への大量送信',
};

function finishIfDone(i: Incident): void {
  const b = i.battle;
  if (b.taken.includes('db') || i.downtime >= MAX_DOWNTIME) i.over = 'C';
  // 隔離したままでは、相手が黙っても終わらない(損害が増え続ける)
  else if (i.turn >= MAX_TURNS || (i.idle >= 2 && !b.isolated.length && !Object.values(b.access).some(Boolean))) {
    i.over = b.taken.length || i.downtime > HALT_DOWNTIME ? 'B' : i.downtime || i.impact > LIGHT_IMPACT ? 'A' : 'S';
  }
}

/** 攻撃者が1手進める。守りが変わると、次の手を考え直す */
export function attackerTurn(i: Incident): LogLine[] {
  if (i.over) return [];
  i.turn++;
  const b = i.battle;
  const at = stamp(i.turn);
  const down = b.isolated.reduce((n, h) => n + downtimeOf(h), 0);
  i.impact += down;
  i.downtime += down;
  const outage: LogLine[] = down ? [{ kind: 'alert', text: `${at} helpdesk 「仕事が止まっています」(隔離中の損害 +${down})` }] : [];
  if (i.stunned > 0 || i.downtime >= MAX_DOWNTIME) {
    i.stunned = Math.max(0, i.stunned - 1);
    finishIfDone(i);
    return [...outage, { kind: 'info', text: `${at} fw01 攻撃元からの通信が止まっています` }];
  }
  b.trace = 0;
  b.count = 0;
  i.plan ??= solveFrom(b);
  const move = i.plan.shift();
  if (!move) {
    i.plan = null;
    i.idle++;
    finishIfDone(i);
    return [...outage, { kind: 'ok', text: `${at} fw01 DROP SRC=${i.source} 不正な接続を拒否(攻撃者は手詰まりの様子)` }];
  }
  i.idle = 0;
  i.history.push({ turn: i.turn, type: move.type, host: move.host, ok: succeeds(b, move) });
  i.last = { host: move.host, turn: i.turn };
  act(b, move);
  const host = b.world.hosts[move.host];
  const watch = ['scan', 'exploit', 'crack', 'phish', 'sqli'].includes(move.type) ? b.defense.controls.ids : b.defense.controls.edr;
  // 外から直接届くのは公開区画と偽メールだけ。持ち出しは内から外へ出る
  const outside = move.type === 'phish' || (INTERNET_FACING.includes(move.host) && !b.access[move.host]);
  const route = move.type === 'exfil' ? `SRC=${host.ip} DST=${i.source} DPT=443` : `SRC=${outside ? i.source : '10.0.x.x(内部)'} DST=${host.ip} DPT=${move.type === 'phish' ? 25 : host.ports[0].split('/')[0]}`;
  const lines: LogLine[] = [...outage, { kind: 'info', text: `${at} fw01 kernel: ACCEPT ${route}` }];
  if (watch > 0 || move.type === 'exfil') {
    lines.push({ kind: move.type === 'exfil' || move.type === 'privesc' ? 'alert' : 'soc', text: `${at} ${watch > 1 ? 'edr' : 'ids'} 警告: ${SIGNS[move.type]} host=${host.domain}` });
    if (watch > 1 && b.access[move.host]) i.known[move.host] = b.access[move.host];
  }
  if (move.type === 'exfil') i.known[move.host] = 2;
  const from = move.type === 'exfil' ? '外へ向けて通信しています。持ち出しです' : outside ? '外の攻撃者からの通信です' : '社内の別の機器からの通信です。中に入られています';
  lines.push({ kind: 'soc', text: `  → 「${host.name}」: ${from}` });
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
  const isolated = b.isolated.includes(host);
  if (isolated && (id === 'inspect' || id === 'clean' || id === 'isolate')) return no('その機器は隔離済みです。');
  if (id === 'restore' && !isolated) return no('その機器は隔離していません。');
  switch (id) {
    case 'inspect': {
      const level = b.access[host];
      i.known[host] = level;
      i.checked[host] = i.turn;
      return done(level ? 'alert' : 'ok', level ? `${h.domain}: 不審なプロセスを発見(${level === 2 ? '管理者' : '一般'}権限が奪われています)` : `${h.domain}: 異常は見つかりません`);
    }
    case 'clean': {
      const had = b.access[host] > 0;
      b.access[host] = 0;
      i.known[host] = 0;
      if (had) i.cleaned[host] = (i.cleaned[host] ?? 0) + 1;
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
      {
        const extra = host === 'web' ? 'WAF' : host === 'mail' || host === 'pc' ? 'メール遮断ルール' : '';
        if (host === 'web') b.defense.controls.waf = 3;
        if (host === 'mail' || host === 'pc') b.defense.controls.mailfilter = 3;
        if (host === 'pc' || host === 'file' || host === 'admin') b.defense.controls.edr = 3;
        const edr = host === 'pc' || host === 'file' || host === 'admin' ? '端末監視' : '';
        return done('ok', `${h.domain} に緊急パッチを適用しました${[extra, edr].filter(Boolean).map((x) => ` + ${x}`).join('')}`);
      }
    case 'reset':
      if (host === 'decoy') return no('その機器にはアカウントがありません。');
      b.defense.password[host] = 3;
      b.creds = b.creds.filter((x) => x !== host);
      return done('ok', `${h.domain} の管理者パスワードを再設定しました`);
    case 'restore':
      b.isolated = b.isolated.filter((x) => x !== host);
      i.known[host] = 0;
      return done('ok', `${h.domain} の回線を戻しました`);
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

export interface Advice { id: ResponseId | 'wait'; host: HostId; reason: string }

/** 先輩の助言。画面に出ている情報(通信先と調査結果)だけから、次の一手を決める */
export function advise(i: Incident): Advice {
  const b = i.battle;
  const name = (h: HostId) => `「${b.world.hosts[h].name}」`;
  const open = (h: HostId) => !b.isolated.includes(h);
  const patched = (h: HostId) => h === 'decoy' || b.defense.patch[h] >= 3;
  const locked = (h: HostId) => h === 'decoy' || b.defense.password[h] >= 3;
  // 隔離中は損害が増え続けるので、直してすぐ戻す
  const down = b.isolated[0];
  if (down) {
    if (!patched(down)) return { id: 'patch', host: down, reason: `隔離している間に、${name(down)}の穴をふさぎます。` };
    if (!locked(down)) return { id: 'reset', host: down, reason: `戻す前に、${name(down)}のパスワードも変えます。` };
    return { id: 'restore', host: down, reason: `${name(down)}は直りました。損害が増えるので、すぐ回線を戻します。` };
  }
  if ((i.known.db ?? 0) > 0 && open('db')) return { id: 'isolate', host: 'db', reason: `一番大事な${name('db')}に入られています。迷わず回線を抜きます。` };
  const owned = (Object.keys(i.known) as HostId[]).find((h) => (i.known[h] ?? 0) > 0 && open(h));
  if (owned) {
    if (i.blocks && !i.stunned) return { id: 'block', host: owned, reason: `${name(owned)}が乗っ取られています。まず攻撃元を遮断して、直す時間を稼ぎます。` };
    if (!patched(owned)) return { id: 'patch', host: owned, reason: `追い出す前に、${name(owned)}の入口をふさぎます。` };
    if (i.cleaned[owned] && !locked(owned)) return { id: 'reset', host: owned, reason: `また入られました。${name(owned)}のパスワードが破られているようです。変えます。` };
    return { id: 'clean', host: owned, reason: `入口はふさいだので、${name(owned)}から侵入者を追い出します。` };
  }
  const target = i.last?.host;
  // 外に面した機器は、調べるより先にふさぐ。下見の次には攻撃が来る
  if (target && open(target) && INTERNET_FACING.includes(target) && !patched(target)) return { id: 'patch', host: target, reason: `外から${name(target)}が触られています。攻撃される前に穴をふさぎます。` };
  // 一度でも入られたら、次の踏み台になるDBの手前を先に固める
  const intruded = Object.keys(i.checked).length > 0 && i.history.some((h) => h.ok && h.type !== 'scan');
  if (intruded && i.blocks && !i.stunned && open('file') && !(patched('file') && locked('file'))) return { id: 'block', host: 'file', reason: `中に入られました。もう一度遮断して、${name('db')}の手前を固める時間を作ります。` };
  if (intruded && open('file') && !patched('file')) return { id: 'patch', host: 'file', reason: `中に入られました。次に狙われやすい、${name('db')}の手前の${name('file')}を固めます。` };
  if (intruded && open('file') && !locked('file')) return { id: 'reset', host: 'file', reason: `${name('file')}のパスワードも変えて、総当たりを防ぎます。` };
  if (target && open(target) && INTERNET_FACING.includes(target) && !locked(target)) return { id: 'reset', host: target, reason: `${name(target)}はパスワードの総当たりも来ます。変えておきます。` };
  if (target && open(target)) {
    const seen = i.checked[target];
    if (seen !== undefined && seen < (i.last?.turn ?? 0) && !patched(target)) return { id: 'patch', host: target, reason: `${name(target)}はまだ狙われています。穴をふさぎます。` };
    if ((seen ?? -1) < (i.last?.turn ?? 0)) return { id: 'inspect', host: target, reason: `ログに${name(target)}への通信が出ています。乗っ取られていないか確かめます。` };
  }
  if (!locked('db') && open('db')) return { id: 'reset', host: 'db', reason: `今のうちに${name('db')}のパスワードを変えて、盗まれても使えないようにします。` };
  if (target && open(target) && !patched(target)) return { id: 'patch', host: target, reason: `${name(target)}は無事でした。狙われているので先に穴をふさぎます。` };
  return { id: 'wait', host: target ?? 'pc', reason: '打つべき手は打ちました。ログを見て、次の通信を待ちます。' };
}

/** 報告書の1行。何をされて、どうすれば止められたか */
export function reportLine(i: Incident, step: Incident['history'][number]): string {
  const stop: Partial<Record<ActionId, string>> = {
    scan: '下見の段階。ここで気づけば先回りできる', exploit: '緊急パッチで防げる', crack: 'パスワード再設定で防げる', phish: 'メール遮断(メールか社員PCにパッチ)で防げる',
    sqli: 'WAF(Webサーバーにパッチ)で防げる', privesc: '端末監視(社内の機器にパッチ)で防げる', creds: '乗っ取られた機器を駆除すれば防げる',
    login: 'パスワード再設定で盗まれた情報が無効になる', exfil: '隔離で止められる',
  };
  return `${stamp(step.turn).slice(0, 5)} ${i.battle.world.hosts[step.host].name}に${ACTIONS[step.type].name}(${step.ok ? '成功された' : '失敗した'}) — ${stop[step.type] ?? '監視で気づく'}`;
}
