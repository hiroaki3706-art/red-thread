// 「次に何をすればいいか」を、状況から1つだけ選ぶ。
import { linked, type Heist, type Side } from './engine';

export interface Advice { text: string; win: string }

export function advise(h: Heist, side: Side): Advice {
  return side === 'attacker' ? forAttacker(h) : forDefender(h);
}

function forAttacker(h: Heist): Advice {
  const i = h.implant;
  if (!i?.running) {
    if (i?.autorun) return { text: '自動起動で復帰するまで待ちましょう', win: '攻撃コンソール' };
    if (h.mails.some((m) => m.evil)) return { text: '相手が添付を開くのを待っています。削除されたら送り直し', win: '攻撃コンソール' };
    if (h.blocked.includes(h.ip)) return { text: 'IPが遮断されています。「IPを変える」', win: '操作' };
    if (h.tasks.attacker?.name === 'brute') return { text: '総当たり中。パスワードを変えられる前に終われば侵入できます', win: '攻撃コンソール' };
    if (h.passwordLock > 0) return { text: 'パスワードが変えられました。偽メールで侵入しましょう', win: '侵入' };
    return { text: 'まず侵入。偽メールを送るか、パスワードを総当たり', win: '侵入' };
  }
  if (h.blocked.includes(h.ip)) return { text: 'IPが遮断されています。「IPを変える」', win: '操作' };
  if (!linked(h)) return { text: '相手が通信を切っています。つながるまで待ちましょう', win: '操作' };
  if (!h.scanned) return { text: '「偵察」で、盗めるファイルを調べる', win: '操作' };
  if (h.transfer) {
    return { text: h.transfer.speed === 'fast' ? '送信中。相手に警告が出ています' : '送信中。低速は気づかれにくい', win: '標的のファイル' };
  }
  if (!i.autorun) return { text: 'ファイルを盗む。先に「自動起動に登録」すると追い出されにくい', win: '標的のファイル' };
  return { text: '価値の高いファイルを選んで盗む', win: '標的のファイル' };
}

function forDefender(h: Heist): Advice {
  const i = h.implant;
  if (!h.online) return { text: '切断中は損害が増え続けます。対処したら通信をつなぐ', win: '対策' };
  if (i?.found) return { text: '脅威が見つかりました。「隔離して駆除」を押す', win: '対策' };
  if (h.transfer?.speed === 'fast' && h.transfer.seconds >= 4) return { text: '大量に送っている見慣れない接続を「遮断」', win: 'ネットワーク接続' };
  if (i?.running) return { text: 'AppData にある見慣れないプロセスを「終了」。分からなければスキャン', win: 'タスク マネージャー' };
  if (i?.autorun) return { text: '再起動で戻ってきます。自動起動の見慣れない項目を「削除」', win: '自動起動' };
  if (h.log.slice(-3).some((l) => l.includes('4625'))) return { text: '総当たりされています。「パスワード変更」で締め出す', win: '対策' };
  if (h.mails.length > 2) return { text: '新着メールの送信元を確認。添付が .exe のものは「削除」', win: '受信トレイ' };
  return { text: '今のうちに、価値の高いファイルを「暗号化」', win: '守るファイル' };
}
