// 種の数字から、会社まるごと1件分を作る。同じ種なら必ず同じ会社になる。
import type { Case, Host, Objective, ObjectiveKind, Person, RouteKey } from './types';
import { COMPANIES, DEPTS, GIVEN, HOBBIES, PETS, RULES, SURNAMES, type RuleKey } from './words';

export const START_HOUR = 22;
export const clockText = (minute: number) => {
  const total = START_HOUR * 60 + minute;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

function random(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  const shuffle = <T>(list: readonly T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { int, shuffle, pick: <T>(list: readonly T[]) => list[int(list.length)] };
}
type Random = ReturnType<typeof random>;

const pet = (p: Person) => PETS.find(([jp]) => jp === p.pet)![1];
const passwordOf = (rule: RuleKey, p: Person) => ({
  petBorn: `${pet(p)}${p.born}`, nameJoined: `${p.id}${p.joined}`, petJoined: `${pet(p)}${p.joined}`, nameBorn: `${p.id}${p.born}`,
})[rule];
const junk = (r: Random) => Array.from({ length: 12 }, () => r.pick([...'abcdefghjkmnpqrstuvwxyz23456789#%&'])).join('');

function staff(r: Random): Person[] {
  const names = r.shuffle(SURNAMES).slice(0, 5);
  const pets = r.shuffle(PETS);
  const hobbies = r.shuffle(HOBBIES.map((_, i) => i));
  const depts = r.shuffle(DEPTS);
  return names.map(([jp, id], i) => {
    const born = 1975 + r.int(25);
    return {
      id, name: `${jp} ${r.pick(GIVEN)}`, dept: depts[i], pet: pets[i][0], born, joined: Math.min(2025, born + 22 + r.int(5)), hobby: hobbies[i], posts: [],
    };
  });
}

/** 本人の投稿。パスワードの材料と趣味が、ばらばらの投稿に紛れる。言い回しは人ごとに変える */
function writePosts(r: Random, p: Person, slot: number[]): void {
  const age = 2026 - p.born;
  const of = (list: string[], kind: number) => list[(slot[kind] ?? 0) % list.length];
  slot.forEach((_, i) => { slot[i]++; });
  p.posts = r.shuffle([
    of([
      `うちの${p.pet}、今日もキーボードの上で寝てる。仕事にならない。`, `${p.pet}の誕生日ケーキを作った。本人(猫)は無関心。`,
      `残業して帰ったら${p.pet}が玄関で待ってた。泣ける。`, `${p.pet}を病院へ。注射がんばった！`, `待ち受けを新しい${p.pet}の写真にした。`,
    ], 0),
    of([
      `${p.born}年生まれ、今年で${age}歳になりました。`, `同窓会の案内が来た。${p.born}年生まれ集合らしい。`, `健康診断の紙の「${p.born}年」を見て、しみじみ。`,
      `ついに${age}歳。お祝いありがとうございます。`, `${p.born}年の曲ばかり流す店を見つけた。同い年の曲たち。`,
    ], 1),
    of([
      `入社したのが${p.joined}年。早いなあ。`, `${p.joined}年入社の同期と久しぶりにランチ。`, `社員証の写真、${p.joined}年のままなので別人。`,
      `${p.joined}年の春に入ってから、机の位置が5回変わった。`, `永年勤続の一覧に「${p.joined}年入社」で載ってた。`,
    ], 2),
    HOBBIES[p.hobby].post,
    of(['コンビニの新作スイーツが当たりだった。', '雨の日の通勤は本当につらい。', '会議が3つ連続。コーヒー追加。', '給湯室の電子レンジ、また行列。', 'エレベーターが点検中で6階まで階段。'], 3),
  ]);
}

function objective(r: Random, kind: ObjectiveKind, people: Person[], data: Record<string, string[]>): Objective {
  if (kind === 'steal') {
    const names = r.shuffle(['quote_v2.xlsx', 'quote_v3.xlsx', 'quote_final.xlsx', 'quote_final2.xlsx', 'quote_latest.xlsx']).slice(0, 4);
    const good = r.pick(names);
    names.forEach((n, i) => { data[`/srv/data/sales/${n}`] = [`見積書 ${n}`, `合計金額: ${(820 + i * 37) * 10_000}円`, n === good ? '承認印: あり' : '承認印: (スキャン待ち)']; });
    data['/srv/data/sales/approval.log'] = [
      ...names.filter((n) => n !== good).map((n, i) => `12/${10 + i} ${n} 差し戻し`),
      `12/${16 + r.int(5)} ${good} 部長承認。取引先に出すのはこの版。`,
    ];
    return {
      kind, title: '承認された見積書を入手せよ', answer: '', paths: [`/srv/data/sales/${good}`],
      brief: ['依頼主は競合会社の調査員を名乗っている。', '欲しいのは「部長が承認した版」の見積書だけ。版を間違えると報酬は出ない。', '見つけたら scp ファイル名 で手元にコピーする。'],
    };
  }
  if (kind === 'culprit') {
    const [victim, culprit, backup] = r.shuffle(people);
    const pcs = new Map(people.map((p, i) => [p.id, `PC-0${i + 2}`]));
    const day = `12/${14 + r.int(8)}`;
    data['/srv/data/logs/transfer.log'] = [
      `${day} 12:10 user=${culprit.id} from=${pcs.get(culprit.id)} 2MB -> 社内共有`,
      `${day} 23:30 user=${backup.id} from=${pcs.get(backup.id)} 900MB -> backup.internal (定期)`,
      `${day} 02:14 user=${victim.id} from=${pcs.get(culprit.id)} 48MB -> files.drop.example`,
    ];
    data['/srv/data/logs/door.log'] = [
      `${day} ${victim.id} 退館 18:02 (翌朝まで入館なし)`, `${day} ${backup.id} 退館 (記録なし)`, `${day} ${culprit.id} 退館 (記録なし)`,
    ];
    data['/srv/data/logs/assets.csv'] = ['端末,使用者', ...people.map((p) => `${pcs.get(p.id)},${p.id}`)];
    return {
      kind, title: '情報を流した社員を突き止めよ', answer: culprit.id, paths: [],
      brief: ['この会社の社長からの極秘依頼。社内の誰かが設計図を外へ流している。', '記録を突き合わせて犯人を特定し、report 社員ID で報告する(例: report sato)。', '間違いは1回まで。無実の人を告発しないように。'],
    };
  }
  const stamp = `customers_${2024 + r.int(2)}.csv`;
  const copy = `/var/backups/${r.pick(['nightly', 'mirror', 'weekly'])}/${stamp}`;
  data[`/srv/data/marketing/${stamp}`] = ['氏名,電話,住所', '(同意のないまま集められた個人情報 3,200件)'];
  data['/srv/data/marketing/customers_template.csv'] = ['氏名,電話,住所', '(空のひな形)'];
  data[copy] = data[`/srv/data/marketing/${stamp}`];
  data['/etc/crontab'] = ['# 毎晩の控え', `0 3 * * * cp /srv/data/marketing/${stamp} ${copy}`];
  return {
    kind, title: '不正に集められた名簿を、控えごと消せ', answer: '', paths: [`/srv/data/marketing/${stamp}`, copy],
    brief: ['依頼主は、勝手に名簿に載せられた被害者の会。', '個人情報の入った名簿を rm で消す。どこかに控えがあれば、それも消すこと。', '関係ないファイルを消すと、すぐに気づかれる。'],
  };
}

export function generate(seed: number): Case {
  const r = random(seed);
  const [company, slug] = r.pick(COMPANIES);
  const domain = `${slug}.example`;
  const all = staff(r);
  const slot = [r.int(5), r.int(5), r.int(5), r.int(5)];
  all.forEach((p) => writePosts(r, p, slot));
  const [target, chatty, keeper, other, admin] = all;
  const people = [target, chatty, keeper, other];
  const closed = r.pick<RouteKey>(['guess', 'leak', 'phish']);
  const open = (['guess', 'leak', 'phish'] as const).filter((k) => k !== closed);

  const webIp = `203.0.113.${10 + r.int(200)}`;
  const intIp = `10.20.${1 + r.int(9)}.${2 + r.int(200)}`;
  const rules = r.shuffle(Object.keys(RULES) as RuleKey[]);
  const [loginRule, shareRule] = rules;

  const users: Record<string, string> = {};
  people.forEach((p) => { users[p.id] = junk(r); });
  if (open.includes('guess')) users[target.id] = passwordOf(loginRule, target);
  chatty.posts.splice(r.int(3), 0, open.includes('guess')
    ? `会社の共通ルール「${RULES[loginRule]}」でパスワード作れって…${target.name.split(' ')[0]}さんも素直にそれにしてた。大丈夫かな。`
    : '全社でパスワードを長いランダム文字に変更。覚えられない…');
  if (!open.includes('phish')) other.posts.splice(r.int(3), 0, '標的型メール訓練に引っかかった。知らない添付は全社で通報することに。');

  const deploy = `Dp!${junk(r).slice(0, 8)}`;
  if (open.includes('leak')) users.deploy = deploy;
  const web: Record<string, string[]> = {
    '/': [`${company} 公式サイト`, `お知らせ: 年末の営業について`, `リンク: /staff  /contact`],
    '/staff': ['社員紹介', ...all.map((p) => `${p.name}(${p.dept}) ID: ${p.id} ${p === admin ? '※システム管理担当' : ''}`), '各社員の投稿は sns 社員ID で読める'],
    '/contact': [`お問い合わせ: info@${domain}`],
    '/robots.txt': ['User-agent: *', 'Disallow: /bak/'],
    '/bak/': open.includes('leak') ? ['Index of /bak/', 'deploy.env        更新 2026-12-02', 'deploy.env.old    更新 2025-04-11'] : ['403 Forbidden'],
    ...(open.includes('leak') ? {
      '/bak/deploy.env': ['DEPLOY_USER=deploy', `DEPLOY_PASS=${deploy}`, `HOST=${webIp}`],
      '/bak/deploy.env.old': ['DEPLOY_USER=deploy', `DEPLOY_PASS=Dp!${junk(r).slice(0, 8)}`, '# 旧設定'],
    } : {}),
  };

  const intName = r.pick(['fileserv', 'archive', 'kura']);
  const reuse = r.int(2) === 0;
  const sharePass = reuse ? `Sv#${junk(r).slice(0, 9)}` : passwordOf(shareRule, keeper);
  const www: Host = {
    key: 'www', name: 'www', ip: webIp, users,
    files: {
      '/etc/hosts': ['127.0.0.1 localhost', `${webIp} www.${domain}`, `${intIp} ${intName}.internal  # 社内ファイル置き場(社内からのみ)`],
      '/var/www/app/README': reuse
        ? ['メンテ担当へ', `${intName} の share アカウントは、手間なので config.php のDBパスワードと同じにしています。`]
        : ['メンテ担当へ', `${intName} の share アカウントのパスワードは、${keeper.name}さん方式。`, `つまり本人の「${RULES[shareRule]}」。`],
      '/var/www/app/config.php': ['<?php', `$db_user = 'web';`, `$db_pass = '${reuse ? sharePass : junk(r)}';`],
      '/var/log/auth.log': [`${clockText(0)} sshd: サーバー起動`],
    },
  };

  const data: Record<string, string[]> = {};
  const goal = objective(r, r.pick<ObjectiveKind>(['steal', 'culprit', 'erase']), all, data);
  const visit = 25 + r.int(20);
  const int: Host = {
    key: 'int', name: intName, ip: intIp, users: { share: sharePass },
    files: {
      ...data,
      '/var/log/lastlog': [1, 2, 3].map((d) => `${admin.id}  pts/0  12/${27 - d} ${clockText(visit)} - ${clockText(visit + 8)}  (毎晩の点検)`),
      '/var/log/auth.log': [`${clockText(0)} sshd: サーバー起動`],
      '/srv/data/README': ['部署ごとにフォルダ分け。持ち出し禁止。'],
    },
  };

  const enter: Record<RouteKey, string[]> = {
    guess: [`ssh ${target.id}@${webIp}`, users[target.id]],
    leak: [`curl /bak/deploy.env`, `ssh deploy@${webIp}`, deploy],
    phish: [`phish ${target.id} ${HOBBIES[target.hobby].word}`, `ssh ${target.id}@${webIp}`, users[target.id]],
  };
  const finish: Record<ObjectiveKind, string[]> = {
    steal: goal.paths.map((p) => `scp ${p}`), erase: goal.paths.map((p) => `rm ${p}`), culprit: [`report ${goal.answer}`],
  };
  const solutions = Object.fromEntries(open.map((k) => [k, [...enter[k], 'cat /var/www/app/README', `ssh share@${intIp}`, sharePass, ...finish[goal.kind]]]));
  return { seed, company, domain, people: all, admin, hosts: { www, int }, web, open, objective: goal, visit, solutions };
}
