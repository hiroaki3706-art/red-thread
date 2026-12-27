// 練習。1つずつやることを示し、できたら次へ進む。時間切れはない。
import { createHeist, play, step, type Heist, type Side } from './engine';

export interface Lesson {
  title: string;
  text: string;
  /** 光らせるウィンドウ */
  win: string;
  done: (h: Heist) => boolean;
  /** この段階に入るときに、状況を作る */
  enter?: (h: Heist) => Heist;
}

const inspected = (h: Heist, prefix: string) => h.inspected.some((key) => key.startsWith(prefix));

const ATTACK: Lesson[] = [
  { title: '1. 侵入', text: '偽メールを1通えらんで送ってみましょう。正規の会社に似せた差出人になっています。', win: '侵入', done: (h) => Boolean(h.implant) || h.tasks.attacker?.name === 'brute' || h.mails.some((m) => m.evil) },
  { title: '2. 待つ', text: '相手が添付を開くと侵入できます。そのまま少し待ちましょう。', win: '攻撃コンソール', done: (h) => Boolean(h.implant?.running), enter: (h) => ({ ...h, inspected: [...h.inspected, 'tutorial:open'] }) },
  { title: '3. 偵察', text: '「偵察」で、このPCに何があるか調べます。', win: '操作', done: (h) => h.scanned },
  { title: '4. 確認', text: '守る側は囮ファイルを置くことがあります。パスワード一覧の「中身を確認」を押してみましょう。', win: '標的のファイル', done: (h) => Boolean(h.secrets.find((s) => s.id === 'passwords')?.checked) },
  { title: '5. 持ち出し', text: 'パスワード一覧を「こっそり」で盗みます。「高速」は速い代わりに気づかれやすくなります。', win: '標的のファイル', done: (h) => h.secrets.some((s) => s.id === 'passwords' && s.sent >= s.size) },
  { title: '6. 権限昇格', text: '痕跡を消すには管理者権限が必要です。「権限昇格」を押しましょう。', win: '操作', done: (h) => h.admin },
  { title: '7. 痕跡を消す', text: '「ログ消去」でイベントログを消します。ただし「消去された」という記録は残ります。', win: '操作', done: (h) => h.log.some((l) => l.includes('1102')) },
];

/** 守りの練習：侵入済みで、持ち出しが始まっている状況を作る */
function breached(state: Heist): Heist {
  let h = play(state, { type: 'brute', disguise: 0 }).state;
  while (h.tasks.attacker) h = step(h);
  if (!h.implant) return h;
  h.implant.autorun = true;
  h.scanned = true;
  h.transfer = { id: 'mailbox', speed: 'stealth', seconds: 0 };
  h.log.push('02:47:40 レジストリ Run に値が追加されました: OneDriveSync.exe');
  return h;
}

const DEFEND: Lesson[] = [
  {
    title: '1. メールを調べる', text: 'メールが届きました。「調べる」で、本当の差出人と本当のファイル名が分かります。急かすメールは特に確認しましょう。', win: '受信トレイ',
    done: (h) => inspected(h, 'm:'), enter: (h) => play(h, { type: 'phish', lure: 0, disguise: 0 }).state,
  },
  { title: '2. 偽物を消す', text: '国外のサーバーから届き、本当は .exe のメールが偽物です。「削除」しましょう。本物を消すと業務の損害になります。', win: '受信トレイ', done: (h) => !h.mails.some((m) => m.evil) },
  {
    title: '3. 通信を調べる', text: '別の経路から入られました。画面は何も知らせません。ネットワーク接続を「調べる」と、持ち主が分かります。見知らぬ接続先を探しましょう。', win: 'ネットワーク接続',
    done: (h) => h.inspected.includes(`c:${h.ip}`) || h.blocked.includes(h.ip), enter: breached,
  },
  { title: '4. プロセスを調べる', text: 'タスク マネージャーで怪しいものを「調べる」。署名がなく、親が rdpclip.exe のものが侵入者です。', win: 'タスク マネージャー', done: (h) => h.inspected.includes(`p:${h.implant?.pid}`) || !h.implant?.running },
  { title: '5. 再発を防ぐ', text: '先に自動起動の登録を「削除」します。残したまま終了しても、戻ってきます。', win: '自動起動とアカウント', done: (h) => !h.implant?.autorun },
  { title: '6. 追い出す', text: 'そのプロセスを「終了」しましょう。', win: 'タスク マネージャー', done: (h) => !h.implant?.running },
  { title: '7. 締め出す', text: '相手はパスワードで入ってきました。「パスワード変更」で入り直せなくします。', win: '対策', done: (h) => h.blocked.includes(h.ip) || h.passwordLock > 0 },
  { title: '8. 守る', text: '顧客名簿を「暗号化」しておくと、次に入られても読まれません。', win: '守るファイル', done: (h) => Boolean(h.secrets.find((s) => s.id === 'customers')?.encrypted) },
];

export const LESSONS: Record<Side, Lesson[]> = { attacker: ATTACK, defender: DEFEND };

export interface Progress { heist: Heist; lesson: number }

/** できた段階を飛ばして、次の段階の状況を作る */
export function advance(side: Side, { heist, lesson }: Progress): Progress {
  const lessons = LESSONS[side];
  let h = heist;
  let n = lesson;
  while (n < lessons.length && lessons[n].done(h)) {
    n++;
    h = lessons[n]?.enter?.(h) ?? h;
  }
  return { heist: h, lesson: n };
}

export function startTutorial(side: Side): Progress {
  const h = createHeist(undefined, true);
  return advance(side, { heist: LESSONS[side][0].enter?.(h) ?? h, lesson: 0 });
}
