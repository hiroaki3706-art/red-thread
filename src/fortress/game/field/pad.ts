// 打たずに遊ぶためのボタン。いま分かっていることから、押せる行動と、パスワードの材料を作る。
import { here, listDir, type Session } from './engine';
import { HOBBIES, PETS } from './words';

export interface PadAction { label: string; /** 端末に送る行 */ cmd?: string; /** 開くメニュー */ menu?: string }
export interface PadGroup { title: string; actions: PadAction[] }
export interface Choice { label: string; value: string }
export interface PasswordKit { found: Choice[]; words: Choice[]; numbers: Choice[] }

/** ゲーム内の今年(年齢から生まれ年を出す) */
const THIS_YEAR = 2026;

const seen = (s: Session, title: string) => s.docs.some((d) => d.title === title);
const allText = (s: Session) => s.docs.flatMap((d) => d.lines).join('\n');
const surname = (name: string) => `${name.split(' ')[0]}さん`;
const unique = (list: Choice[]) => list.filter((c, i) => list.findIndex((x) => x.value === c.value) === i);

/** 読んだページに名前が出てきた、公開サイトのページ */
export const foundPages = (s: Session) => Object.keys(s.case.web).filter((path) => {
  const name = path.split('/').filter(Boolean).pop();
  return name !== undefined && s.docs.some((d) => d.title.startsWith('Web ') && d.lines.some((l) => l.includes(name)));
});

const PAGE_NAMES: Record<string, string> = {
  '/': '公開サイトを見る', '/staff': '社員紹介を見る', '/contact': '問い合わせ先を見る', '/robots.txt': '隠しページの案内を見る', '/bak/': '控え置き場を見る',
};

export function passwordKit(s: Session): PasswordKit {
  const found: Choice[] = [];
  const words: Choice[] = [];
  const numbers: Choice[] = [];
  for (const doc of s.docs) {
    for (const line of doc.lines) {
      const literal = /_PASS=(\S+)|\$db_pass = '(.+)';|^パスワード: (\S+)/.exec(line);
      const value = literal?.[1] ?? literal?.[2] ?? literal?.[3];
      if (value) found.push({ label: `${value}(${doc.title})`, value });
    }
    const person = s.case.people.find((p) => doc.title === `SNS ${p.id}`);
    if (!person) continue;
    words.push({ label: `${person.id}(${surname(person.name)}の苗字)`, value: person.id });
    const text = doc.lines.join('\n');
    for (const [jp, roman] of PETS) if (text.includes(jp)) words.push({ label: `${roman}(${surname(person.name)}の${jp})`, value: roman });
    for (const [, year] of text.matchAll(/((?:19|20)\d\d)年/g)) numbers.push({ label: `${year}(${surname(person.name)})`, value: year });
    for (const [, age] of text.matchAll(/(\d\d)歳/g)) numbers.push({ label: `${THIS_YEAR - Number(age)}(${surname(person.name)}は${age}歳)`, value: String(THIS_YEAR - Number(age)) });
  }
  return { found: unique(found), words: unique(words), numbers: unique(numbers) };
}

/** 公開サーバーに入るときの行き先 */
const outsideLogin = (s: Session, user: string): PadAction => ({ label: `${user} でログインする`, cmd: `ssh ${user}@${s.case.hosts.www.ip}` });

function personMenu(s: Session, id: string): PadGroup[] {
  const p = s.case.people.find((x) => x.id === id);
  if (!p) return [];
  return [{ title: `${p.name}(${p.id})`, actions: [
    { label: '公開投稿を読む', cmd: `sns ${p.id}` },
    { label: '偽メールを送る…', menu: `phish:${p.id}` },
    outsideLogin(s, p.id),
  ] }];
}

function outside(s: Session): PadGroup[] {
  const pages = [...new Set(['/', ...(s.docs.length ? ['/robots.txt'] : []), ...foundPages(s)])];
  const groups: PadGroup[] = [{ title: '調べる', actions: pages.map((p) => ({ label: `${seen(s, `Web ${p}`) ? '✓ ' : ''}${PAGE_NAMES[p] ?? `${p} を読む`}`, cmd: `curl ${p}` })) }];
  if (seen(s, 'Web /staff')) {
    groups.push({ title: '社員を選ぶ', actions: s.case.people.map((p) => ({ label: `${seen(s, `SNS ${p.id}`) ? '✓ ' : ''}${surname(p.name)} ▸`, menu: `person:${p.id}` })) });
  }
  if (allText(s).includes('DEPLOY_USER=deploy')) groups.push({ title: '見つけたアカウント', actions: [outsideLogin(s, 'deploy')] });
  return groups;
}

function inside(s: Session): PadGroup[] {
  const at = here(s)!;
  const names = listDir(s, at.host, at.cwd);
  const files = names.filter((n) => !n.endsWith('/'));
  const { objective } = s.case;
  const groups: PadGroup[] = [{ title: `いまの場所 ${at.cwd}`, actions: [
    ...(at.cwd === '/' ? [] : [{ label: '↑ 1つ上へ', cmd: 'cd ..' }]),
    ...names.filter((n) => n.endsWith('/')).map((n) => ({ label: `📁 ${n}`, cmd: `cd ${n.slice(0, -1)}` })),
    ...files.map((n) => ({ label: `📄 ${n} を読む`, cmd: `cat ${n}` })),
  ] }];
  const verb = objective.kind === 'steal' ? 'scp' : objective.kind === 'erase' ? 'rm' : '';
  if (verb && at.host === 'int' && at.cwd !== '/' && files.length) {
    groups.push({ title: '目的の操作', actions: files.map((n) => ({ label: `${verb === 'scp' ? '⬇ 持ち出す' : '🗑 消す'}: ${n}`, cmd: `${verb} ${n}` })) });
  }
  const moves: PadAction[] = [];
  const hosts = s.docs.some((d) => d.title.endsWith(':/etc/hosts'));
  if (at.host === 'www' && hosts && allText(s).includes('share アカウント')) moves.push({ label: '社内サーバーに share で入る', cmd: `ssh share@${s.case.hosts.int.ip}` });
  if (objective.kind === 'culprit' && s.known.includes('int')) moves.push({ label: '犯人を報告する…', menu: 'report' });
  if (seen(s, 'Web /staff')) moves.push({ label: '社員の投稿を読む…', menu: 'posts' });
  moves.push({ label: '自分の足跡を消す', cmd: 'wipe' }, { label: '5分待つ', cmd: 'wait' }, { label: '接続を切る', cmd: 'exit' });
  groups.push({ title: '行動', actions: moves });
  return groups;
}

export function padOf(s: Session, menu: string): PadGroup[] {
  const back: PadGroup = { title: '', actions: [{ label: '← 戻る', menu: '' }] };
  const [kind, id = ''] = menu.split(':');
  if (kind === 'person') return [...personMenu(s, id), back];
  if (kind === 'posts') return [{ title: '誰の投稿を読む？', actions: s.case.people.map((p) => ({ label: `${seen(s, `SNS ${p.id}`) ? '✓ ' : ''}${surname(p.name)}`, cmd: `sns ${p.id}` })) }, back];
  if (kind === 'phish') return [{ title: '送る件名を選ぶ(本人が開きたくなるものを)', actions: HOBBIES.map((h) => ({ label: `「${h.subject}」`, cmd: `phish ${id} ${h.word}` })) }, back];
  if (kind === 'report') return [{ title: '誰が流した？(間違いは1回まで)', actions: s.case.people.map((p) => ({ label: p.name, cmd: `report ${p.id}` })) }, back];
  return here(s) ? inside(s) : outside(s);
}
