// 潜入調査の画面。進み具合は「打った行の列」として端末に残し、開き直すと同じ状況を作り直す。
import { CANCEL, LIMIT, createSession, execute, here, hintOf, listDir, promptOf, replay, scoreOf, type Line, type Session } from '../game/field/engine';
import { clockText } from '../game/field/generate';
import { foundPages, padOf, passwordKit, type Choice } from '../game/field/pad';
import { TITLE, btn, esc } from './panels';

const SAVE = 'ops-field';
const RECORD = 'ops-field-record';
const GRADE_ORDER = ['-', 'C', 'B', 'A', 'S'];

export interface Field { seed: number; daily: string; inputs: string[]; memo: string; session: Session }
interface Record_ { solved: number; daily: string; grade: string }

const read = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('Could not save the investigation', error);
    return false;
  }
};

export const today = () => new Date().toLocaleDateString('sv-SE');
const dailySeed = (day: string) => Number(day.replaceAll('-', '')) * 31 + 7;
const recordOf = (): Record_ => read(RECORD, { solved: 0, daily: '', grade: '-' });

export function save(f: Field): boolean {
  const { seed, daily, inputs, memo, session } = f;
  return write(SAVE, { seed, daily, inputs, memo, hints: session.hints });
}

export function load(): Field | null {
  const saved = read<(Omit<Field, 'session'> & { hints: number }) | null>(SAVE, null);
  if (!saved || !Array.isArray(saved.inputs)) return null;
  const session = replay(saved.seed, saved.inputs, saved.hints);
  return session.result ? null : { seed: saved.seed, daily: saved.daily, inputs: saved.inputs, memo: saved.memo, session };
}

export function discard(): void {
  try {
    localStorage.removeItem(SAVE);
  } catch (error) {
    console.warn('Could not clear the investigation', error);
  }
}

export function start(kind: 'daily' | 'random'): Field {
  const daily = kind === 'daily' ? today() : '';
  const seed = daily ? dailySeed(daily) : Math.floor(Math.random() * 1_000_000_000);
  const f: Field = { seed, daily, inputs: [], memo: '', session: createSession(seed) };
  save(f);
  return f;
}

export function submit(f: Field, text: string): Line[] {
  const lines = execute(f.session, text);
  if (!lines.length) return lines;
  f.inputs.push(text);
  if (f.session.result) finish(f);
  else save(f);
  return lines;
}

function finish(f: Field): void {
  discard();
  if (f.session.result !== 'win') return;
  const record = recordOf();
  record.solved++;
  if (f.daily) {
    const grade = scoreOf(f.session).grade;
    const best = record.daily === f.daily ? record.grade : '-';
    record.daily = f.daily;
    record.grade = GRADE_ORDER.indexOf(grade) > GRADE_ORDER.indexOf(best) ? grade : best;
  }
  write(RECORD, record);
}

/** 打ちかけの言葉を、命令・社員ID・ファイル名で補う */
export function complete(f: Field, text: string): string {
  const s = f.session;
  const words = text.split(' ');
  const last = words.pop() ?? '';
  const at = here(s);
  const names = !words.length ? ['help', 'nmap', 'curl', 'sns', 'ssh', 'phish', 'exit', 'ls', 'cd', 'cat', 'grep', 'wipe', 'wait', 'scp', 'rm', 'report']
    : words[0] === 'sns' || words[0] === 'phish' || words[0] === 'report' ? s.case.people.map((p) => p.id)
      : words[0] === 'curl' ? foundPages(s)
        : at ? pathsNear(s, last) : [];
  const hits = names.filter((n) => n.startsWith(last));
  if (!hits.length) return text;
  let common = hits[0];
  while (!hits.every((h) => h.startsWith(common))) common = common.slice(0, -1);
  return [...words, common].join(' ');
}

function pathsNear(s: Session, typed: string): string[] {
  const at = here(s)!;
  const cut = typed.lastIndexOf('/') + 1;
  const base = typed.slice(0, cut);
  const dir = base ? (base.startsWith('/') ? base : `${at.cwd}/${base}`).replace(/\/+/g, '/').replace(/(.)\/$/, '$1') : at.cwd;
  return listDir(s, at.host, dir).map((n) => base + n);
}

const INPUT_KEY = 'ops-field-input';
/** 打たずにボタンで遊ぶのが標準 */
export const typing = () => read<string>(INPUT_KEY, 'pad') === 'keys';
export const toggleTyping = () => { write(INPUT_KEY, typing() ? 'pad' : 'keys'); };

/** ボタン操作で開いているメニューと、組み立て中のパスワード */
export interface Pad { menu: string; word: string; number: string }
export const freshPad = (): Pad => ({ menu: '', word: '', number: '' });

const pick = (part: 'word' | 'number', list: Choice[], chosen: string) =>
  list.map((c) => btn('field-pick', esc(`${part}:${c.value}`), esc(c.label), `aria-pressed="${c.value === chosen}"`)).join('');
const section = (title: string, buttons: string) => `${title ? `<h4>${title}</h4>` : ''}<div>${buttons}</div>`;

function passwordHtml(s: Session, pad: Pad): string {
  const kit = passwordKit(s);
  const built = pad.word + pad.number;
  const none = '<small>材料がありません。戻って、社員の投稿や置き忘れた控えを読みましょう。</small>';
  return [
    kit.found.length ? section('見つけたパスワードを使う', kit.found.map((c) => btn('field-type', esc(c.value), esc(c.label))).join('')) : '',
    section('組み立てる ① 言葉', pick('word', kit.words, pad.word) || none),
    section('② 数字', pick('number', kit.numbers, pad.number) || none),
    section('', `${btn('field-type', esc(built), built ? `「${esc(built)}」でログイン` : '言葉と数字を選ぶ', `class="primary" ${pad.word && pad.number ? '' : 'disabled'}`)}${btn('field-type', CANCEL, '← やめる')}`),
  ].join('');
}

export function padHtml(f: Field, pad: Pad): string {
  const s = f.session;
  const toggle = btn('field-input', '', typing() ? '▦ ボタンで選ぶ' : '⌨ 自分で打つ', 'class="toggle-input"');
  if (typing()) return section('', toggle);
  const body = s.auth ? passwordHtml(s, pad)
    : padOf(s, pad.menu).map((g) => section(g.title, g.actions.map((a) =>
      (a.cmd ? btn('field-type', esc(a.cmd), esc(a.label)) : btn('field-menu', esc(a.menu ?? ''), esc(a.label)))).join(''))).join('');
  return body + section('', toggle);
}

export function boardHtml(f: Field): string {
  const s = f.session;
  const c = s.case;
  const at = here(s);
  const node = (name: string, sub: string, state: string) => `<li class="${state}"><b>${name}</b><small>${sub}</small></li>`;
  const hostNode = (key: 'www' | 'int', label: string) => {
    const known = s.known.includes(key);
    return node(known ? c.hosts[key].name : '???', known ? `${label} ${c.hosts[key].ip}` : '未発見', at?.host === key ? 'on' : s.shells.some((x) => x.host === key) ? 'via' : known ? '' : 'unknown');
  };
  const alert = Math.round(s.alert);
  return `<div class="field-board">
    <div class="field-status"><span>時刻 <b>${clockText(s.minute)}</b></span>
      <span class="meter ${alert >= 70 ? 'hot' : alert >= 40 ? 'warm' : ''}"><span>相手の警戒</span><b>${alert}%</b><i style="width:${(alert / LIMIT) * 100}%"></i></span></div>
    <ol class="field-net">${node('あなた', 'kali', at ? 'via' : 'on')}${hostNode('www', '公開サーバー')}${hostNode('int', '社内サーバー')}</ol>
    <div class="field-chat" aria-live="polite">${s.chat.length ? s.chat.map((l) => `<p>${esc(l)}</p>`).join('') : '<p class="quiet">社内チャットは静かだ。派手に動くと、管理者が気づく。</p>'}</div></div>`;
}

const nextStep = (s: Session) => (s.auth ? 'パスワードを入力する(言葉と数字を組み合わせる)。' : !here(s) ? '公開サイトとSNSを調べて、入り口を作る。' : here(s)!.host === 'www' ? '中のメモを読み、社内サーバーへ進む。' : '目的を果たす。点検の時刻に注意。');

export function panelHtml(f: Field): string {
  const s = f.session;
  const { objective, company, domain } = s.case;
  const docs = s.docs.map((d, i) => btn('field-doc', i, esc(d.title))).join('');
  return `<p class="case">${f.daily ? `今日の案件 ${f.daily}` : '飛び込みの案件'} ・ 対象: ${company}(www.${domain})</p>
    <h2>${objective.title}</h2>${objective.brief.map((l) => `<p>${l}</p>`).join('')}
    <p class="stake"><b>次にやること</b> ${nextStep(s)}</p>
    <h3>手帳(読んだ資料)</h3><div class="field-docs">${docs || '<small>まだ何も読んでいません。</small>'}</div>
    <h3>メモ</h3><textarea id="memo" rows="4" placeholder="推理のメモ(この案件が終わるまで残ります)">${esc(f.memo)}</textarea>
    ${btn('field-hint', '', `先輩に相談する(評価 −10)`, 'class="big"')}
    <div class="grid2">${btn('field-quit', '', '依頼を断る', 'class="danger"')}${btn('home', '', '中断してホーム')}</div>
    <p class="note">下のボタンで進められます。自分で打つときは、Tabで補完、↑↓で打った行を呼び出せます。パスワードは半角小文字のローマ字です。登場する会社・人物・手口はすべて架空です。</p>`;
}

export function menuHtml(saved: Field | null): string {
  const record = recordOf();
  const done = record.daily === today() ? `今日の最高評価: <b>${record.grade}</b>` : '今日の案件はまだ解いていません。';
  return `<h2>潜入調査</h2><p><b>ボタンを選ぶだけ</b>で、会社を調べて入り込みます(コマンドを打つこともできます)。<b>答えは画面に出ません。</b>社員の投稿や置き忘れたメモから推理してください。</p>
    <ul class="weak"><li>会社・社員・入り口・目的は、<b>案件ごとに変わる</b></li><li>管理者は生きています。騒ぐと<b>チャットで気づき、アカウントを止め</b>ます</li>
    <li>管理者は<b>決まった時刻に点検</b>に来ます。どこかに記録があります</li></ul>
    <p>${done} <small>通算 ${record.solved} 件解決</small></p>
    ${saved ? btn('field-resume', '', `▶ 続きから(${saved.session.case.company} ${clockText(saved.session.minute)})`, 'class="primary big"') : ''}
    ${btn('field-daily', '', '今日の案件を受ける', `class="big ${saved ? '' : 'primary'}"`)}${btn('field-random', '', '別の案件を受ける', 'class="big"')}
    ${saved ? '<p class="note">新しい案件を受けると、途中の案件は消えます。</p>' : ''}
    <p class="note">この調査の報酬は評価と記録だけです(資金・経験値は増えません)。</p>${btn('home', '', '← ホームへ')}`;
}

export function resultHtml(f: Field): string {
  const s = f.session;
  const win = s.result === 'win';
  const score = scoreOf(s);
  const why = s.wrongReports >= 2 ? '2回の誤った告発で、依頼は打ち切られました。' : '警戒が限界に達し、回線を抜かれました。';
  return `<div class="overlay ${win ? '' : 'breach'}"><div class="dialog" role="dialog" aria-modal="true"><h2>${win ? '依頼達成' : '任務失敗'}</h2>
    ${win ? `<p class="grade g${score.grade}">${score.grade}</p><p>${score.points}点</p>` : `<p>${why}</p>`}
    <p class="note">経過 ${s.minute}分 ・ 警戒 ${Math.round(s.alert)}% ・ 相談 ${s.hints}回</p>
    <div class="row">${btn('field-random', '', '次の案件へ', 'class="primary"')}${btn('share', '', '結果をコピー')}${btn('home', '', 'ホームへ')}</div></div></div>`;
}

export const shareText = (f: Field) =>
  `${TITLE} 潜入調査 ${f.daily || '(飛び込み案件)'}: ${f.session.result === 'win' ? `評価${scoreOf(f.session).grade}` : '失敗'} ・ ${f.session.minute}分 ・ 警戒${Math.round(f.session.alert)}%`;

export function hint(f: Field): string {
  f.session.hints++;
  save(f);
  return hintOf(f.session);
}

export const docHtml = (f: Field, index: number) => {
  const doc = f.session.docs[index];
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true"><h2>${esc(doc.title)}</h2><pre class="ransom doc">${esc(doc.lines.join('\n'))}</pre>
    <div class="row">${btn('close', '', '閉じる', 'class="primary"')}</div></div></div>`;
};

export const prompt = (f: Field) => promptOf(f.session);
