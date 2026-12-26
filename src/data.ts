import { t } from './i18n';
import type { AchievementDef, AchievementId, PerkDef, PerkId } from './types';

export interface SettingDef {
  id: string;
  title: string;
  desc: string;
  rooms: string[];
  weapons: string[];
  victims: string[];
}

export const SETTINGS: SettingDef[] = [
  {
    id: 'manor',
    title: t('霧の洋館・書斎', 'Misty Manor'),
    desc: t('嵐で孤立した山荘の書斎で、当主が密室の状態で倒れていた。', 'A storm has cut off the mountain lodge. The master of the house lies dead in a locked room.'),
    rooms: [t('書斎', 'Study'), t('温室', 'Greenhouse'), t('ワインセラー', 'Wine Cellar'), t('図書室', 'Library'), t('食堂', 'Dining Hall'), t('玄関ホール', 'Entrance Hall'), t('音楽室', 'Music Room'), t('撞球室', 'Billiard Room')],
    weapons: [t('真鍮の燭台', 'brass candlestick'), t('銀のペーパーナイフ', 'silver letter opener'), t('毒入りブランデー', 'poisoned brandy')],
    victims: [t('黒田 厳一郎（当主）', 'Genichiro Kuroda (head of house)'), t('黒田 冴子（前妻）', 'Saeko Kuroda (ex-wife)')],
  },
  {
    id: 'museum',
    title: t('深夜の私立美術館', 'Midnight Museum'),
    desc: t('閉館後の展示室で、著名な鑑定士が警備網をすり抜けた何者かに襲われた。', 'After closing time, a renowned appraiser was attacked by someone who slipped past security.'),
    rooms: [t('中央展示室', 'Main Gallery'), t('修復室', 'Restoration Lab'), t('収蔵庫', 'Vault'), t('館長室', 'Director\'s Office'), t('監視室', 'Security Room'), t('中庭テラス', 'Courtyard Terrace'), t('版画室', 'Print Room'), t('搬入口', 'Loading Dock')],
    weapons: [t('大理石の胸像', 'marble bust'), t('額縁のワイヤー', 'picture-frame wire'), t('彫刻用のノミ', 'sculpting chisel')],
    victims: [t('白石 宗像（主席鑑定士）', 'Munakata Shiraishi (chief appraiser)'), t('藤堂 雅人（パトロン）', 'Masato Todo (patron)')],
  },
  {
    id: 'train',
    title: t('豪華寝台列車・極星号', 'The Polaris Night Train'),
    desc: t('雪山を走る夜行特級の個室車両で、密約を握る実業家が命を落とした。', 'On a luxury sleeper crossing snowy mountains, a businessman holding a secret deal has died.'),
    rooms: [t('一等個室A', 'Suite A'), t('食堂車', 'Dining Car'), t('展望ラウンジ', 'Observation Lounge'), t('機関室前デッキ', 'Engine Deck'), t('車掌室', 'Conductor\'s Room'), t('荷物室', 'Baggage Car'), t('バーラウンジ', 'Bar Lounge'), t('一等個室B', 'Suite B')],
    weapons: [t('氷のアイスピック', 'ice pick'), t('重い真鍮スパナ', 'heavy brass wrench'), t('睡眠薬入り紅茶', 'drugged tea')],
    victims: [t('神崎 龍二（投資家）', 'Ryuji Kanzaki (investor)'), t('橘 玲子（新聞記者）', 'Reiko Tachibana (journalist)')],
  },
  {
    id: 'penthouse',
    title: t('高層ペントハウス', 'Skyline Penthouse'),
    desc: t('セキュリティ完備の最上階パーティ会場。停電の隙に秘密が闇に葬られた。', 'A top-floor party with airtight security. During a blackout, a secret was buried in the dark.'),
    rooms: [t('メインサロン', 'Grand Salon'), t('サーバールーム', 'Server Room'), t('VIPラウンジ', 'VIP Lounge'), t('キッチン', 'Kitchen'), t('屋上テラス', 'Rooftop Terrace'), t('執務室', 'Office'), t('シアタールーム', 'Home Theater'), t('ゲストルーム', 'Guest Room')],
    weapons: [t('クリスタルデキャンタ', 'crystal decanter'), t('セキュリティワイヤー', 'security cable'), t('希少な毒薬アンプル', 'vial of rare poison')],
    victims: [t('西園寺 誠（IT企業CEO）', 'Makoto Saionji (tech CEO)'), t('氷室 薫（顧問弁護士）', 'Kaoru Himuro (lawyer)')],
  },
  {
    id: 'island',
    title: t('孤島の観測研究所', 'Island Research Station'),
    desc: t('連絡船が途絶えた絶海の研究所。機密データと共に主任研究員が殺害された。', 'No ferry can reach the island lab. The lead researcher was killed along with classified data.'),
    rooms: [t('第1実験室', 'Lab 1'), t('観測ドーム', 'Observatory Dome'), t('低温保管庫', 'Cold Storage'), t('通信室', 'Radio Room'), t('医務室', 'Infirmary'), t('地下発電室', 'Generator Room'), t('資料室', 'Archive'), t('食料庫', 'Pantry')],
    weapons: [t('液体窒素ボンベ', 'liquid nitrogen tank'), t('医療用メス', 'scalpel'), t('特殊合金レンチ', 'alloy wrench')],
    victims: [t('鷹司 博士（所長）', 'Dr. Takatsukasa (director)'), t('蓮見 蓮（主任研究員）', 'Ren Hasumi (lead researcher)')],
  },
];

export interface SuspectTemplate {
  name: string;
  role: string;
  color: string;
  initials: string;
  styleIdx: number;
}

export const SUSPECT_POOL: SuspectTemplate[] = [
  { name: t('霧島 玲央', 'Reo Kirishima'), role: t('秘書', 'Secretary'), color: '#e63946', initials: 'KR', styleIdx: 0 },
  { name: t('九条 綾香', 'Ayaka Kujo'), role: t('資産家令嬢', 'Heiress'), color: '#4cc9f0', initials: 'KA', styleIdx: 1 },
  { name: t('佐伯 健吾', 'Kengo Saeki'), role: t('元刑事', 'Ex-Detective'), color: '#f4a261', initials: 'SK', styleIdx: 2 },
  { name: t('真壁 透', 'Toru Makabe'), role: t('主治医', 'Family Doctor'), color: '#2a9d8f', initials: 'MT', styleIdx: 3 },
  { name: t('御影 雫', 'Shizuku Mikage'), role: t('美術商', 'Art Dealer'), color: '#b5838d', initials: 'MS', styleIdx: 1 },
  { name: t('伊吹 剛', 'Go Ibuki'), role: t('警備主任', 'Security Chief'), color: '#e9c46a', initials: 'IG', styleIdx: 2 },
  { name: t('蒼井 美咲', 'Misaki Aoi'), role: t('研究者', 'Researcher'), color: '#72efdd', initials: 'AM', styleIdx: 0 },
  { name: t('堂本 陣', 'Jin Domoto'), role: t('顧問弁護士', 'Attorney'), color: '#ff758f', initials: 'DJ', styleIdx: 3 },
  { name: t('榊 原一', 'Genichi Sakaki'), role: t('執事', 'Butler'), color: '#a8dadc', initials: 'SH', styleIdx: 2 },
  { name: t('如月 蓮', 'Ren Kisaragi'), role: t('フリー記者', 'Freelance Reporter'), color: '#ffb703', initials: 'KL', styleIdx: 0 },
  { name: t('水無月 凛', 'Rin Minazuki'), role: t('修復師', 'Restorer'), color: '#cdb4db', initials: 'MR', styleIdx: 1 },
  { name: t('黒羽 誠', 'Makoto Kurobane'), role: t('システム技師', 'System Engineer'), color: '#90be6d', initials: 'KM', styleIdx: 3 },
];

export const PERKS: Record<PerkId, PerkDef> = {
  polygraph: {
    id: 'polygraph',
    name: t('嘘発見器', 'Lie Detector'),
    icon: '📟',
    kind: 'active',
    desc: t('1事件に1回、未解決の「嘘の証言」カードを1枚ハイライトする。', 'Once per case, highlights one unsolved lie.'),
  },
  crosscheck: {
    id: 'crosscheck',
    name: t('タイムライン照合', 'Timeline Check'),
    icon: '⏱️',
    kind: 'active',
    desc: t('1事件に1回、未解決の矛盾ペア1組の片方のカードを点滅させる。', 'Once per case, flashes one card of an unsolved contradiction.'),
  },
  lockdown: {
    id: 'lockdown',
    name: t('現場封鎖', 'Lockdown'),
    icon: '🚧',
    kind: 'passive',
    desc: t('毎事件の制限ターン+2。じっくり矛盾を探せる。', '+2 turns every case. Take your time.'),
  },
  instinct: {
    id: 'instinct',
    name: t('刑事の勘', 'Hunch'),
    icon: '⚡',
    kind: 'passive',
    desc: t('毎事件、最初の誤リンク1回のターン消費を無効化する。', 'Your first wrong link each case costs no turn.'),
  },
  interrogate: {
    id: 'interrogate',
    name: t('徹底尋問', 'Grilling'),
    icon: '🔦',
    kind: 'passive',
    desc: t('矛盾を1つ暴くたびに残りターン+1。', '+1 turn for every contradiction you expose.'),
  },
  autoclear: {
    id: 'autoclear',
    name: t('アリバイ裏取り', 'Background Check'),
    icon: '📋',
    kind: 'passive',
    desc: t('事件開始時、無実の容疑者1名を自動で「白」判定にする。', 'Each case starts with one innocent suspect cleared.'),
  },
  backup: {
    id: 'backup',
    name: t('鑑識の応援', 'Forensic Backup'),
    icon: '🔬',
    kind: 'passive',
    desc: t('事件開始時、無実を裏付ける追加の客観証拠を1枚開示する。', 'Each case starts with an extra piece of evidence backing an innocent.'),
  },
  reputation: {
    id: 'reputation',
    name: t('名探偵の威光', 'Sleuth\'s Fame'),
    icon: '🏅',
    kind: 'passive',
    desc: t('獲得時に最大信頼度+1＆信頼度1回復。事件解決スコア+25%。', '+1 max trust and heal 1. +25% case score.'),
  },
};

export function suspectSvg(color: string, styleIdx: number): string {
  const hat =
    styleIdx === 2
      ? `<path d="M18 22 L46 22 L41 13 L23 13 Z" fill="#181414"/><rect x="14" y="21" width="36" height="3.5" rx="1.5" fill="#181414"/>`
      : styleIdx === 1
        ? `<path d="M20 28 C20 14, 44 14, 44 28 L46 38 L18 38 Z" fill="#181414"/>`
        : '';
  const glasses =
    styleIdx === 3
      ? `<rect x="23" y="27" width="7" height="5" rx="1" fill="none" stroke="${color}" stroke-width="1.5"/><rect x="34" y="27" width="7" height="5" rx="1" fill="none" stroke="${color}" stroke-width="1.5"/><line x1="30" y1="29.5" x2="34" y2="29.5" stroke="${color}" stroke-width="1.5"/>`
      : '';
  return `<svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
    <rect width="64" height="64" rx="4" fill="#231d1a"/>
    <circle cx="32" cy="32" r="24" fill="${color}" opacity="0.18"/>
    <path d="M12 64 C14 47, 50 47, 52 64 Z" fill="#181414"/>
    <path d="M26 48 L32 55 L38 48" fill="none" stroke="${color}" stroke-width="2"/>
    <circle cx="32" cy="30" r="11" fill="#181414"/>
    ${hat}
    ${glasses}
  </svg>`;
}

export const ACHIEVEMENTS: Record<AchievementId, AchievementDef> = {
  first_solve: {
    id: 'first_solve',
    title: t('最初の真実', 'First Truth'),
    icon: '🔍',
    desc: t('初めて事件を解決し、真犯人を逮捕する。', 'Solve your first case.'),
  },
  perfect_case: {
    id: 'perfect_case',
    title: t('完璧なる推理', 'Flawless'),
    icon: '✨',
    desc: t('誤リンク0回かつ致命的矛盾を暴いて事件を解決する。', 'Solve a case with no wrong links after exposing the fatal lie.'),
  },
  catch_forgery: {
    id: 'catch_forgery',
    title: t('偽装工作の看破', 'Forgery Buster'),
    icon: '🎞️',
    desc: t('改ざん・偽造された提出証拠の矛盾を暴く。', 'Expose forged evidence.'),
  },
  expose_accomplice: {
    id: 'expose_accomplice',
    title: t('共犯者の自白', 'Accomplice Exposed'),
    icon: '🤝',
    desc: t('犯人を庇う共犯者の偽証を暴く。', 'Break an accomplice covering for the culprit.'),
  },
  note_taker: {
    id: 'note_taker',
    title: t('現場のメモ魔', 'Note Taker'),
    icon: '📝',
    desc: t('捜査ボードに付箋メモを貼り付ける。', 'Pin a sticky note to the board.'),
  },
  daily_clear: {
    id: 'daily_clear',
    title: t('本日の名探偵', 'Sleuth of the Day'),
    icon: '📅',
    desc: t('デイリー特別事件をクリアする。', 'Clear a daily case.'),
  },
  full_clear: {
    id: 'full_clear',
    title: t('赤い糸の終着点', 'End of the Thread'),
    icon: '🏆',
    desc: t('キャンペーン全5事件を完全制覇する。', 'Clear all 5 campaign cases.'),
  },
  mastermind: {
    id: 'mastermind',
    title: t('糸の先にいた者', 'The Weaver Unmasked'),
    icon: '🕸️',
    desc: t('5事件を裏で操っていた黒幕を暴く。', 'Unmask the mastermind behind all five cases.'),
  },
  zero_miss_run: {
    id: 'zero_miss_run',
    title: t('神域の洞察眼', 'All-Seeing'),
    icon: '👁️',
    desc: t('誤リンク0回のまま全5事件をクリアする。', 'Clear all 5 cases without a single wrong link.'),
  },
};
