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
    title: '霧の洋館・書斎',
    desc: '嵐で孤立した山荘の書斎で、当主が密室の状態で倒れていた。',
    rooms: ['書斎', '温室', 'ワインセラー', '図書室', '食堂', '玄関ホール', '音楽室', '撞球室'],
    weapons: ['真鍮の燭台', '銀のペーパーナイフ', '毒入りブランデー'],
    victims: ['黒田 厳一郎（当主）', '黒田 冴子（前妻）'],
  },
  {
    id: 'museum',
    title: '深夜の私立美術館',
    desc: '閉館後の展示室で、著名な鑑定士が警備網をすり抜けた何者かに襲われた。',
    rooms: ['中央展示室', '修復室', '収蔵庫', '館長室', '監視室', '中庭テラス', '版画室', '搬入口'],
    weapons: ['大理石の胸像', '額縁のワイヤー', '彫刻用のノミ'],
    victims: ['白石 宗像（主席鑑定士）', '藤堂 雅人（パトロン）'],
  },
  {
    id: 'train',
    title: '豪華寝台列車・極星号',
    desc: '雪山を走る夜行特級の個室車両で、密約を握る実業家が命を落とした。',
    rooms: ['一等個室A', '食堂車', '展望ラウンジ', '機関室前デッキ', '車掌室', '荷物室', 'バーラウンジ', '一等個室B'],
    weapons: ['氷のアイスピック', '重い真鍮スパナ', '睡眠薬入り紅茶'],
    victims: ['神崎 龍二（投資家）', '橘 玲子（新聞記者）'],
  },
  {
    id: 'penthouse',
    title: '高層ペントハウス',
    desc: 'セキュリティ完備の最上階パーティ会場。停電の隙に秘密が闇に葬られた。',
    rooms: ['メインサロン', 'サーバールーム', 'VIPラウンジ', 'キッチン', '屋上テラス', '執務室', 'シアタールーム', 'ゲストルーム'],
    weapons: ['クリスタルデキャンタ', 'セキュリティワイヤー', '希少な毒薬アンプル'],
    victims: ['西園寺 誠（IT企業CEO）', '氷室 薫（顧問弁護士）'],
  },
  {
    id: 'island',
    title: '孤島の観測研究所',
    desc: '連絡船が途絶えた絶海の研究所。機密データと共に主任研究員が殺害された。',
    rooms: ['第1実験室', '観測ドーム', '低温保管庫', '通信室', '医務室', '地下発電室', '資料室', '食料庫'],
    weapons: ['液体窒素ボンベ', '医療用メス', '特殊合金レンチ'],
    victims: ['鷹司 博士（所長）', '蓮見 蓮（主任研究員）'],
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
  { name: '霧島 玲央', role: '秘書', color: '#e63946', initials: 'KR', styleIdx: 0 },
  { name: '九条 綾香', role: '資産家令嬢', color: '#4cc9f0', initials: 'KA', styleIdx: 1 },
  { name: '佐伯 健吾', role: '元刑事', color: '#f4a261', initials: 'SK', styleIdx: 2 },
  { name: '真壁 透', role: '主治医', color: '#2a9d8f', initials: 'MT', styleIdx: 3 },
  { name: '御影 雫', role: '美術商', color: '#b5838d', initials: 'MS', styleIdx: 1 },
  { name: '伊吹 剛', role: '警備主任', color: '#e9c46a', initials: 'IG', styleIdx: 2 },
  { name: '蒼井 美咲', role: '研究者', color: '#72efdd', initials: 'AM', styleIdx: 0 },
  { name: '堂本 陣', role: '顧問弁護士', color: '#ff758f', initials: 'DJ', styleIdx: 3 },
  { name: '榊 原一', role: '執事', color: '#a8dadc', initials: 'SH', styleIdx: 2 },
  { name: '如月 蓮', role: 'フリー記者', color: '#ffb703', initials: 'KL', styleIdx: 0 },
  { name: '水無月 凛', role: '修復師', color: '#cdb4db', initials: 'MR', styleIdx: 1 },
  { name: '黒羽 誠', role: 'システム技師', color: '#90be6d', initials: 'KM', styleIdx: 3 },
];

export const PERKS: Record<PerkId, PerkDef> = {
  polygraph: {
    id: 'polygraph',
    name: '嘘発見器',
    icon: '📟',
    kind: 'active',
    desc: '1事件に1回、未解決の「嘘の証言」カードを1枚ハイライトする。',
  },
  crosscheck: {
    id: 'crosscheck',
    name: 'タイムライン照合',
    icon: '⏱️',
    kind: 'active',
    desc: '1事件に1回、未解決の矛盾ペア1組の片方のカードを点滅させる。',
  },
  lockdown: {
    id: 'lockdown',
    name: '現場封鎖',
    icon: '🚧',
    kind: 'passive',
    desc: '毎事件の制限ターン+2。じっくり矛盾を探せる。',
  },
  instinct: {
    id: 'instinct',
    name: '刑事の勘',
    icon: '⚡',
    kind: 'passive',
    desc: '毎事件、最初の誤リンク1回のターン消費を無効化する。',
  },
  interrogate: {
    id: 'interrogate',
    name: '徹底尋問',
    icon: '🔦',
    kind: 'passive',
    desc: '矛盾を1つ暴くたびに残りターン+1。',
  },
  autoclear: {
    id: 'autoclear',
    name: 'アリバイ裏取り',
    icon: '📋',
    kind: 'passive',
    desc: '事件開始時、無実の容疑者1名を自動で「白」判定にする。',
  },
  backup: {
    id: 'backup',
    name: '鑑識の応援',
    icon: '🔬',
    kind: 'passive',
    desc: '事件開始時、無実を裏付ける追加の客観証拠を1枚開示する。',
  },
  reputation: {
    id: 'reputation',
    name: '名探偵の威光',
    icon: '🏅',
    kind: 'passive',
    desc: '獲得時に最大信頼度+1＆信頼度1回復。事件解決スコア+25%。',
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
    title: '最初の真実',
    icon: '🔍',
    desc: '初めて事件を解決し、真犯人を逮捕する。',
  },
  perfect_case: {
    id: 'perfect_case',
    title: '完璧なる推理',
    icon: '✨',
    desc: '誤リンク0回かつ致命的矛盾を暴いて事件を解決する。',
  },
  catch_forgery: {
    id: 'catch_forgery',
    title: '偽装工作の看破',
    icon: '🎞️',
    desc: '改ざん・偽造された提出証拠の矛盾を暴く。',
  },
  expose_accomplice: {
    id: 'expose_accomplice',
    title: '共犯者の自白',
    icon: '🤝',
    desc: '犯人を庇う共犯者の偽証を暴く。',
  },
  note_taker: {
    id: 'note_taker',
    title: '現場のメモ魔',
    icon: '📝',
    desc: '捜査ボードに付箋メモを貼り付ける。',
  },
  daily_clear: {
    id: 'daily_clear',
    title: '本日の名探偵',
    icon: '📅',
    desc: 'デイリー特別事件をクリアする。',
  },
  full_clear: {
    id: 'full_clear',
    title: '赤い糸の終着点',
    icon: '🏆',
    desc: 'キャンペーン全5事件を完全制覇する。',
  },
  zero_miss_run: {
    id: 'zero_miss_run',
    title: '神域の洞察眼',
    icon: '👁️',
    desc: '誤リンク0回のまま全5事件をクリアする。',
  },
};
