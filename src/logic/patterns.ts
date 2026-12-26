import type { CardKind, Claim, Suspect } from '../types';

export interface CardDraft {
  kind: CardKind;
  title: string;
  body: string;
  timestamp: string;
  suspectIds: string[];
  isLie: boolean;
  isForged?: boolean;
  claims: Claim[];
}

export interface PairDraft {
  lie: CardDraft;
  proof: CardDraft;
  title: string;
  explanation: string;
}

export interface Scene {
  culprit: Suspect;
  witness: Suspect;
  witnessRoom: string;
  crimeRoom: string;
  /** 犯人が嘘のアリバイに使う、誰もいない部屋 */
  trapRoom: string;
  ownRoom: string;
  weapon: string;
  crimeTime: string;
  preTime: string;
  afterTime: string;
}

type Pattern = (s: Scene) => PairDraft;

const lie = (
  s: Scene,
  title: string,
  body: string,
  claims: Claim[],
  extra: Partial<CardDraft> = {},
): CardDraft => ({
  kind: 'testimony',
  title,
  body,
  timestamp: s.crimeTime,
  suspectIds: [s.culprit.id],
  isLie: true,
  claims,
  ...extra,
});

const proof = (
  s: Scene,
  title: string,
  body: string,
  claims: Claim[],
  extra: Partial<CardDraft> = {},
): CardDraft => ({
  kind: 'evidence',
  title,
  body,
  timestamp: s.crimeTime,
  suspectIds: [s.culprit.id],
  isLie: false,
  claims,
  ...extra,
});

const forged = (s: Scene, title: string, body: string, claims: Claim[]): CardDraft =>
  lie(s, title, body, claims, { kind: 'forged', isForged: true });

/** 偽造証拠を使うアリバイ。共犯者が「犯人は trapRoom にいた」と庇える形に揃える */
export const FORGERY_PATTERNS: Pattern[] = [
  (s) => ({
    lie: forged(
      s,
      `提出証拠・${s.trapRoom}のカメラ映像`,
      `【${s.culprit.name}提出】${s.crimeTime}の${s.trapRoom}の映像。${s.culprit.name}が読書している姿が映っている。`,
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'video' },
      ],
    ),
    proof: proof(
      s,
      '設備保守・電源停止ログ',
      `管理記録：${s.preTime}〜${s.afterTime}の間、${s.trapRoom}の監視カメラは点検のため電源断（録画不可）だった。`,
      [{ type: 'invalidRecording', id: 'video' }],
      { suspectIds: [] },
    ),
    title: '改ざんされたアリバイ映像',
    explanation: `${s.culprit.name}が提出した録画は偽造だった。同じ時刻、${s.trapRoom}のカメラは電源が切れていた。`,
  }),
  (s) => ({
    lie: forged(
      s,
      `提出証拠・${s.trapRoom}で撮った写真`,
      `【${s.culprit.name}提出】「${s.crimeTime}に${s.trapRoom}で撮った自撮りだ」。画面には撮影時刻の表示がある。`,
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'photo' },
      ],
    ),
    proof: proof(
      s,
      '画像解析レポート',
      `解析結果：提出写真の撮影日は事件の3日前。時刻表示は後から書き換えられている。`,
      [{ type: 'invalidRecording', id: 'photo' }],
      { suspectIds: [] },
    ),
    title: '撮影日を偽った写真',
    explanation: `写真は事件の3日前に撮られたもので、${s.culprit.name}が時刻を書き換えていた。`,
  }),
];

export const ALIBI_PATTERNS: Pattern[] = [
  (s) => ({
    lie: lie(
      s,
      `${s.culprit.name}の証言`,
      `「${s.crimeTime}頃は${s.trapRoom}で一人静かに過ごしていた。${s.crimeRoom}には近づいてもいない。」`,
      [{ type: 'at', who: s.culprit.id, room: s.trapRoom }],
    ),
    proof: proof(
      s,
      `防犯カメラ映像・${s.trapRoom}`,
      `解析結果：${s.preTime}〜${s.afterTime}の間、${s.trapRoom}は無人で、人影は一切映っていない。`,
      [{ type: 'emptyRoom', room: s.trapRoom }],
      { suspectIds: [] },
    ),
    title: '無人の部屋の虚偽アリバイ',
    explanation: `${s.culprit.name}は「${s.trapRoom}にいた」と証言したが、同じ時刻の部屋は無人だった。`,
  }),
  (s) => ({
    lie: lie(
      s,
      `${s.culprit.name}の証言`,
      `「${s.crimeTime}頃は${s.witnessRoom}で${s.witness.name}と二人で話し込んでいた。」`,
      [{ type: 'at', who: s.culprit.id, room: s.witnessRoom }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    proof: proof(
      s,
      `${s.witness.name}の証言`,
      `「${s.crimeTime}頃は${s.witnessRoom}にいたけど、ずっと一人きりだった。誰とも会っていない。」`,
      [{ type: 'alone', who: s.witness.id, room: s.witnessRoom }],
      { kind: 'testimony', suspectIds: [s.witness.id] },
    ),
    title: '同伴証言の食い違い',
    explanation: `${s.culprit.name}は「${s.witness.name}と話していた」と主張したが、${s.witness.name}は一人だったと否定している。`,
  }),
  (s) => ({
    lie: lie(
      s,
      `${s.culprit.name}の証言`,
      `「事件の夜、${s.crimeRoom}の電子錠には一度も触れていない。」`,
      [{ type: 'didNot', who: s.culprit.id, deed: 'enterCrimeRoom' }],
    ),
    proof: proof(
      s,
      `${s.crimeRoom}・入室ログ`,
      `認証記録：${s.preTime}、${s.culprit.name}のIDカードで${s.crimeRoom}の扉が解錠されている。`,
      [{ type: 'did', who: s.culprit.id, deed: 'enterCrimeRoom' }],
      { timestamp: s.preTime },
    ),
    title: '隠された入室記録',
    explanation: `${s.culprit.name}は「鍵に触れていない」と嘘をついたが、${s.preTime}の解錠記録が残っていた。`,
  }),
  (s) => ({
    lie: lie(
      s,
      `${s.culprit.name}の証言`,
      `「${s.crimeTime}は通信圏外の${s.trapRoom}にいた。携帯も端末も一切使っていない。」`,
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'didNot', who: s.culprit.id, deed: 'useDevice' },
      ],
    ),
    proof: proof(
      s,
      '館内Wi-Fi・接続ログ',
      `通信記録：${s.crimeTime}に${s.culprit.name}の端末が${s.crimeRoom}の中継器へ接続し、操作されている。`,
      [
        { type: 'at', who: s.culprit.id, room: s.crimeRoom },
        { type: 'did', who: s.culprit.id, deed: 'useDevice' },
      ],
    ),
    title: '通信ログの矛盾',
    explanation: `${s.culprit.name}は「端末を使っていない」と証言したが、${s.crimeTime}に${s.crimeRoom}で通信していた。`,
  }),
  (s) => ({
    lie: lie(
      s,
      `${s.culprit.name}の証言`,
      `「${s.crimeTime}ちょうどに、内線で${s.witness.name}へ電話をかけて話していた。」`,
      [{ type: 'did', who: s.culprit.id, deed: 'callWitness' }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    proof: proof(
      s,
      '内線の発着信履歴',
      `交換機記録：${s.preTime}〜${s.afterTime}の間、${s.culprit.name}から${s.witness.name}への発信は一件もない。`,
      [{ type: 'didNot', who: s.culprit.id, deed: 'callWitness' }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    title: '存在しない内線通話',
    explanation: `${s.culprit.name}が語った電話は、交換機の記録に残っていなかった。`,
  }),
];

const excuse = (s: Scene, body: string, claims: Claim[]): CardDraft =>
  lie(s, `${s.culprit.name}の苦しい弁明`, body, claims, { kind: 'confession' });

export const EXCUSE_PATTERNS: Pattern[] = [
  (s) => ({
    lie: excuse(
      s,
      `「確かに${s.crimeRoom}の近くまでは行った。だが${s.crimeTime}には自分の部屋へ戻って内側から鍵をかけていた！」`,
      [{ type: 'at', who: s.culprit.id, room: s.ownRoom }],
    ),
    proof: proof(
      s,
      '自室ドア・スマートロック履歴',
      `記録：${s.culprit.name}が自室に入ったのは${s.afterTime}。${s.crimeTime}の時点では不在だった。`,
      [{ type: 'notAt', who: s.culprit.id, room: s.ownRoom }],
      { timestamp: s.afterTime },
    ),
    title: '決定的な時刻の破綻',
    explanation: `${s.culprit.name}は「${s.crimeTime}に自室にいた」と弁明したが、入室したのは${s.afterTime}だった。`,
  }),
  (s) => ({
    lie: excuse(
      s,
      `「認めるよ、${s.crimeRoom}を覗いたのは確かだ。だが凶器の${s.weapon}には指一本触れていない！」`,
      [{ type: 'didNot', who: s.culprit.id, deed: 'touchWeapon' }],
    ),
    proof: proof(
      s,
      '鑑識報告・凶器の付着物',
      `鑑定結果：凶器「${s.weapon}」から${s.culprit.name}と一致する指紋を検出。`,
      [{ type: 'did', who: s.culprit.id, deed: 'touchWeapon' }],
      { timestamp: s.afterTime },
    ),
    title: '凶器との直接的矛盾',
    explanation: `${s.culprit.name}は「凶器に触れていない」と言い張ったが、${s.weapon}から本人の指紋が出た。`,
  }),
  (s) => ({
    lie: excuse(
      s,
      `「様子を見に行っただけだ。何もしていないから、今夜は一度も着替えていない！」`,
      [{ type: 'didNot', who: s.culprit.id, deed: 'changeClothes' }],
    ),
    proof: proof(
      s,
      '洗濯室の回収物',
      `発見記録：${s.afterTime}、${s.culprit.name}の名札が付いた上着が濡れた状態で回収された。本人はその後、別の服を着ている。`,
      [{ type: 'did', who: s.culprit.id, deed: 'changeClothes' }],
      { timestamp: s.afterTime },
    ),
    title: '消された返り血',
    explanation: `${s.culprit.name}は「着替えていない」と主張したが、犯行直後に上着を処分していた。`,
  }),
];
