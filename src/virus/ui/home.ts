// ホーム画面と、オンラインの待合室。
import { WIN_DAMAGE } from '../heist/engine';
import { RANKS, nextRank, rankName, rankOf } from '../heist/ranks';
import { isMuted } from '../../audio';
import { logo } from '../../fortress/ui/art';
import { CODE_LENGTH, type MatchKind } from '../online/match';
import type { Profile } from '../base/profile';
import { btn, esc } from './html';
import { wallet } from './meta';

export interface HomeInfo {
  number: number;
  streak: number;
  cleared: boolean;
  easy: { done: number; total: number };
  hard: { done: number; total: number };
  profile: Profile;
  /** 開けなかったURLの説明など */
  notice: string;
}

export interface Lobby {
  kind: MatchKind;
  /** choose: 部屋を作るか入るか。waiting: 相手待ち。joining: 接続中 */
  step: 'choose' | 'waiting' | 'joining';
  code: string;
  error: string;
  /** 自分のランクポイント */
  points: number;
}

const card = (act: string, id: string, icon: string, title: string, text: string, badge = '') =>
  `<button class="card" data-act="${act}" data-id="${id}"><span class="card-icon">${icon}</span><span class="card-title">${title}</span><span class="card-text">${text}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</button>`;

export function homeHtml(h: HomeInfo): string {
  return `<div class="home">
    <p class="boot">NIGHT-PC &gt; 2:47 AM &gt; 不審な動作を検出しました</p>
    <h1 class="logo">ウイルス追放</h1>
    <p class="lead">深夜、あなたのPCの中に何かがいる。<br>調べて、順番を考えて、追い出してください。</p>
    ${wallet(h.profile)}<p class="error" role="alert">${esc(h.notice)}</p>
    <p class="pc-note">この作品はパソコン（横長の画面）向けです。スマホでは操作しづらい場合があります。</p><div class="cards">
      ${card('daily', '', '📅', '本日の感染', `毎日1問。第${h.number}回`, h.cleared ? '✅ クリア済み' : h.streak > 0 ? `🔥 ${h.streak}日連続中` : '未挑戦')}
      ${card('story', 'easy', '📖', '物語（やさしい）', '操作を覚えながら進む8章', `${h.easy.done} / ${h.easy.total}章`)}
      ${card('story', 'hard', '🔥', '物語（むずかしい）', '新しい仕掛けの6章', `${h.hard.done} / ${h.hard.total}章`)}
      ${card('lobby', 'versus', '⚔️', '情報の攻防戦', '盗む側と守る側が、同時に動く')}
      ${card('lobby', 'coop', '🤝', '2人で協力', '調べる人と操作する人に分かれる')}
      ${card('maker', '', '🛠', 'ウイルス工房', '自分で考えた罠を作って配る')}
      ${card('base', '', '💻', 'マイPC', '自分のPCの守りを固める')}
      ${card('practice', '', '🎲', '練習問題', '何問でも。記録は残りません')}
      <a class="card" href="../fortress/"><span class="card-icon">${logo}</span><span class="card-title">ZERO DAY OPS（試作）</span><span class="card-text">自社を守り、相手をハッキングする対戦</span><span class="badge">NEW</span></a>
    </div>
    <div class="row center">${btn('mute', '', isMuted() ? '🔇 音：切' : '🔊 音：入')}</div>
  </div>`;
}

/** ランクの状況と、練習・ランク戦の入口 */
function rankHtml(points: number): string {
  const next = nextRank(points);
  const ladder = RANKS.map((r) => `<li class="${r === rankOf(points) ? 'now' : ''}">${r.icon}<small>${r.name}<br>${r.min}〜</small></li>`).join('');
  return `<p class="rank-now">あなたのランク：<b>${rankName(points)}</b>（${points}P${next ? `・${next.name}まであと${next.min - points}P` : '・最高ランク'}）</p>
    <ol class="ladder">${ladder}</ol>
    <p>はじめての人はこちら</p><div class="row center">${btn('tutorial', 'defender', '🎓 守りを練習')}${btn('tutorial', 'attacker', '🎓 攻撃を練習')}</div>
    <p>ランク戦（CPU）：上のランクほど相手は速く、手が増えます</p><div class="row center">${btn('cpu', 'defender', '🛡 守る', 'class="primary"')}${btn('cpu', 'attacker', '😈 盗む', 'class="primary"')}</div>
    <p>友だちと戦う（部屋を作った人が最初は防御側。勝敗でランクが動きます）</p>`;
}

export function lobbyHtml(l: Lobby): string {
  const coop = l.kind === 'coop';
  const about = coop
    ? '<p><b>調査担当</b>はハッシュや正規ファイル一覧を見られますが、操作できません。<b>操作担当</b>は操作できますが、ハッシュが見えません。話しながら進めてください（通話するか、画面内のチャットを使います）。</p>'
    : `<p>3分間、二人が<b>同時に</b>動きます。攻撃側は侵入して情報を盗み、防御側は見張って守ります。被害が${WIN_DAMAGE}以上なら攻撃側の勝ちです。</p>`;
  const body = l.step === 'waiting'
    ? `<p>この合言葉を相手に伝えてください。</p><p class="code">${esc(l.code)}</p>
       <div class="row center">${btn('copy-code', l.code, '合言葉をコピー', 'class="primary"')}</div><p>相手の参加を待っています…</p>`
    : l.step === 'joining' ? '<p>接続しています…</p>'
      : `${coop ? '' : rankHtml(l.points)}<div class="row center">${btn('host', '', '部屋を作る', coop ? 'class="primary"' : '')}</div>
         <p>または、相手の合言葉を入力して参加します。</p>
         <form data-join class="row center"><input name="code" maxlength="${CODE_LENGTH}" placeholder="合言葉" aria-label="合言葉" autocomplete="off" autocapitalize="characters" required><button>参加する</button></form>`;
  return `<div class="home"><h1 class="logo small">${coop ? '🤝 2人で協力' : '⚔️ 情報の攻防戦'}</h1>
    <div class="window panel"><div class="titlebar">接続の準備</div><div class="window-body">${about}${body}
      <p class="error" role="alert">${esc(l.error)}</p>
      <p class="note">2台のブラウザを直接つなぎます（仲介に PeerJS の無料サーバーを使用）。接続する相手には、あなたのIPアドレスが伝わります。知っている人と遊んでください。</p></div></div>
    <div class="row center">${btn('home', '', '🏠 ホームへ戻る')}</div></div>`;
}
