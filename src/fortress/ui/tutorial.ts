// 実際の画面で手を動かして覚える練習。守りは空なので、失敗しても何も減らない。
import type { ActionId } from '../game/battle';
import type { HostId } from '../game/content';

export const TUTORIAL_SEED = 0;

export interface Step { type: ActionId; host: HostId; text: string }

export const STEPS: Step[] = [
  { type: 'scan', host: 'mail', text: 'まず偵察です。図の「メールサーバー」を選び、ポートスキャンします(端末に scan mail と打ってもOK)。' },
  { type: 'exploit', host: 'mail', text: 'スキャンで稼働中のソフトとバージョンが分かりました。「脆弱性を突く」を押し、バージョンが影響範囲に入り、条件の機能が有効なものを選びます。' },
  { type: 'osint', host: 'pc', text: '次は人を調べます。「社員PC」を選び、公開情報を調べます。追跡されません。' },
  { type: 'phish', host: 'pc', text: '社員の事情に合う件名の偽メールを送ります。' },
  { type: 'privesc', host: 'pc', text: '今は一般ユーザーです。権限昇格では、一番強い権限(SYSTEM)で動き、あなたの所属グループが書き換えられるサービスを選びます。' },
  { type: 'creds', host: 'pc', text: '管理者になれば、保存されたパスワードを集められます。' },
  { type: 'scan', host: 'admin', text: '手に入れた認証情報で奥へ。「管理者PC」をスキャンします。' },
  { type: 'login', host: 'admin', text: '盗んだ認証でログインすると、正規の利用者に見えて静かです。' },
  { type: 'creds', host: 'admin', text: '管理者PCには、データベースのパスワードがあるはずです。' },
  { type: 'scan', host: 'db', text: 'いよいよ「顧客データベース」です。スキャンします。' },
  { type: 'login', host: 'db', text: 'ログインします。' },
  { type: 'exfil', host: 'db', text: 'データを持ち出せば成功です。' },
];
