import { describe, expect, it } from 'vitest';
import { createSession, execute, here, replay, scoreOf, type Session } from '../src/fortress/game/field/engine';
import { padOf, passwordKit } from '../src/fortress/game/field/pad';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);

/** ボタンに出ている行だけを押す */
function press(s: Session, cmd: string): void {
  const menus = [''];
  for (let i = 0; i < menus.length; i++) {
    for (const action of padOf(s, menus[i]).flatMap((g) => g.actions)) {
      if (action.cmd === cmd) { execute(s, cmd); return; }
      if (action.menu && !menus.includes(action.menu)) menus.push(action.menu);
    }
  }
  throw new Error(`no button for: ${cmd} (seed ${s.case.seed})`);
}

/** フォルダを1段ずつ開いて、ファイルを操作する */
function onFile(s: Session, verb: string, path: string): void {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop()!;
  while (here(s)!.cwd !== '/') press(s, 'cd ..');
  parts.forEach((dir) => press(s, `cd ${dir}`));
  press(s, `${verb} ${name}`);
}

/** 解き方の手順を、ボタンだけでたどる */
function playByButtons(seed: number, route: 'guess' | 'leak' | 'phish'): Session {
  const s = createSession(seed);
  const c = s.case;
  press(s, 'curl /');
  press(s, 'curl /staff');
  if (route === 'leak') {
    press(s, 'curl /robots.txt');
    press(s, 'curl /bak/');
  }
  for (const line of c.solutions[route]!) {
    const [verb, arg = ''] = line.split(' ');
    if (s.auth) {
      const kit = passwordKit(s);
      const buildable = kit.words.some((w) => kit.numbers.some((n) => w.value + n.value === line));
      expect([seed, line, buildable || kit.found.some((f) => f.value === line)]).toEqual([seed, line, true]);
      execute(s, line);
    } else if (verb === 'cat' || verb === 'scp' || verb === 'rm') {
      if (line === 'cat /var/www/app/README') onFile(s, 'cat', '/etc/hosts');
      onFile(s, verb, arg);
      if (line === 'cat /var/www/app/README' && here(s)) onFile(s, 'cat', '/var/www/app/config.php');
    } else {
      // パスワードの材料になる投稿は、ログインの前に読んでおく
      if (verb === 'ssh' && !here(s)) c.people.filter((p) => arg.startsWith(`${p.id}@`)).forEach((p) => press(s, `sns ${p.id}`));
      if (verb === 'ssh' && here(s)) c.people.filter((p) => s.docs.some((d) => d.lines.some((l) => l.includes(`${p.name}さん方式`)))).forEach((p) => press(s, `sns ${p.id}`));
      press(s, line);
    }
  }
  return s;
}

describe('潜入調査', () => {
  it('打たなくても、ボタンだけで最後まで解ける', () => {
    for (const seed of SEEDS) {
      for (const route of createSession(seed).case.open) expect([seed, route, playByButtons(seed, route).result]).toEqual([seed, route, 'win']);
    }
  });


  it('どの会社も、開いている2つの入り口のどちらからでも解ける', () => {
    for (const seed of SEEDS) {
      const c = createSession(seed).case;
      expect(c.open).toHaveLength(2);
      for (const route of c.open) {
        const s = replay(seed, c.solutions[route]!);
        expect([seed, route, s.result]).toEqual([seed, route, 'win']);
        expect(scoreOf(s).grade).toBe('S');
      }
    }
  });

  it('目的と閉じた入り口は、会社ごとに変わる', () => {
    const cases = SEEDS.map((seed) => createSession(seed).case);
    expect(new Set(cases.map((c) => c.objective.kind)).size).toBe(3);
    expect(new Set(cases.map((c) => c.open.join())).size).toBe(3);
    expect(new Set(cases.map((c) => c.company)).size).toBeGreaterThan(5);
  });

  it('社内の機器には外から届かない', () => {
    const s = createSession(1);
    execute(s, `ssh share@${s.case.hosts.int.ip}`);
    expect(s.auth).toBeNull();
  });

  it('失敗を重ねると回線を抜かれ、それ以上は操作できない', () => {
    const s = createSession(1);
    for (let i = 0; i < 8; i++) {
      execute(s, `ssh root@${s.case.hosts.www.ip}`);
      execute(s, 'wrong');
    }
    expect(s.result).toBe('lose');
    expect(execute(s, 'help')).toEqual([]);
  });

  it('管理者の点検の時間に社内にいると、見つかって締め出される', () => {
    const c = createSession(1).case;
    const s = replay(1, c.solutions[c.open[0]]!.slice(0, -c.objective.paths.length || -1));
    expect(s.shells.some((x) => x.host === 'int')).toBe(true);
    for (let i = 0; i < 13; i++) execute(s, 'wait');
    expect(s.shells.some((x) => x.host === 'int')).toBe(false);
    expect(s.alert).toBeGreaterThanOrEqual(40);
  });
});
