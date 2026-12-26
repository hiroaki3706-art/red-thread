import { t } from '../i18n';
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
  /** 最終対決で犯人が蒸し返す反論（犯人の嘘のみ） */
  retort?: string;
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
      t(`提出証拠・${s.trapRoom}のカメラ映像`, `Submitted: ${s.trapRoom} camera footage`),
      t(`【${s.culprit.name}提出】${s.crimeTime}の${s.trapRoom}の映像。${s.culprit.name}が読書している姿が映っている。`, `[From ${s.culprit.name}] Footage of the ${s.trapRoom} at ${s.crimeTime}. It shows ${s.culprit.name} quietly reading.`),
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'video' },
      ],
    ),
    proof: proof(
      s,
      t('設備保守・電源停止ログ', 'Maintenance power log'),
      t(`管理記録：${s.preTime}〜${s.afterTime}の間、${s.trapRoom}の監視カメラは点検のため電源断（録画不可）だった。`, `Log: from ${s.preTime} to ${s.afterTime} the ${s.trapRoom} camera was powered off for service. It could not record.`),
      [{ type: 'invalidRecording', id: 'video' }],
      { suspectIds: [] },
    ),
    retort: t('映像という動かぬ証拠があるんだ。これ以上、何を疑う？', 'There is video. What more do you want?'),
    title: t('改ざんされたアリバイ映像', 'Doctored alibi footage'),
    explanation: t(`${s.culprit.name}が提出した録画は偽造だった。同じ時刻、${s.trapRoom}のカメラは電源が切れていた。`, `The video from ${s.culprit.name} was faked. The ${s.trapRoom} camera was off at that time.`),
  }),
  (s) => ({
    lie: forged(
      s,
      t(`提出証拠・${s.trapRoom}で撮った写真`, `Submitted: photo from the ${s.trapRoom}`),
      t(`【${s.culprit.name}提出】「${s.crimeTime}に${s.trapRoom}で撮った自撮りだ」。画面には撮影時刻の表示がある。`, `[From ${s.culprit.name}] "A selfie I took in the ${s.trapRoom} at ${s.crimeTime}." A timestamp is visible.`),
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'photo' },
      ],
    ),
    proof: proof(
      s,
      t('画像解析レポート', 'Image analysis report'),
      t('解析結果：提出写真の撮影日は事件の3日前。時刻表示は後から書き換えられている。', 'Result: the photo was taken three days before the murder. The timestamp was edited later.'),
      [{ type: 'invalidRecording', id: 'photo' }],
      { suspectIds: [] },
    ),
    retort: t('写真は嘘をつかない。あれはあの夜の私だ！', 'Photos do not lie. That is me, that night!'),
    title: t('撮影日を偽った写真', 'A photo with a false date'),
    explanation: t(`写真は事件の3日前に撮られたもので、${s.culprit.name}が時刻を書き換えていた。`, `The photo was three days old. ${s.culprit.name} had rewritten the time.`),
  }),
  (s) => ({
    lie: forged(
      s,
      t('提出証拠・通話の録音', 'Submitted: call recording'),
      t(`【${s.culprit.name}提出】「${s.crimeTime}に${s.trapRoom}から友人と話した録音だ。時報も入っている。」`, `[From ${s.culprit.name}] "A call I made from the ${s.trapRoom} at ${s.crimeTime}. You can hear the time signal."`),
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'audio' },
      ],
    ),
    proof: proof(
      s,
      t('音声解析レポート', 'Audio analysis'),
      t('解析結果：時報の部分に継ぎ目がある。別の日の録音に後から貼り付けたもの。', 'The time signal has a splice. It was pasted onto a recording from another day.'),
      [{ type: 'invalidRecording', id: 'audio' }],
      { suspectIds: [] },
    ),
    retort: t('時報まで録れている。あの時刻の声に間違いない！', 'You can hear the time signal. That was my voice at that hour!'),
    title: t('継ぎ接ぎの録音', 'A spliced recording'),
    explanation: t(`${s.culprit.name}の録音は、別の日の会話に時報を貼り合わせたものだった。`, `${s.culprit.name} glued a time signal onto a conversation from another day.`),
  }),
  (s) => ({
    lie: forged(
      s,
      t('提出証拠・署名入りの作業記録', 'Submitted: signed work log'),
      t(`【${s.culprit.name}提出】「${s.crimeTime}、${s.trapRoom}にて作業」と自筆で記された記録。`, `[From ${s.culprit.name}] A handwritten log: "${s.crimeTime}, working in the ${s.trapRoom}."`),
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'recording', id: 'log' },
      ],
    ),
    proof: proof(
      s,
      t('筆跡・インク鑑定', 'Ink analysis'),
      t('鑑定結果：この行だけインクが新しい。事件の後に書き足されている。', 'Only this line uses fresh ink. It was added after the murder.'),
      [{ type: 'invalidRecording', id: 'log' }],
      { suspectIds: [] },
    ),
    retort: t('自分の手で記録を残してある。それが全てだ！', 'I wrote it down myself. That settles it!'),
    title: t('後から足された一行', 'The line added later'),
    explanation: t(`作業記録の一行は、${s.culprit.name}が事件の後に書き足したものだった。`, `${s.culprit.name} added that line to the log after the crime.`),
  }),
];

export const ALIBI_PATTERNS: Pattern[] = [
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「${s.crimeTime}頃は${s.trapRoom}で一人静かに過ごしていた。${s.crimeRoom}には近づいてもいない。」`, `"Around ${s.crimeTime} I was alone in the ${s.trapRoom}. I never went near the ${s.crimeRoom}."`),
      [{ type: 'at', who: s.culprit.id, room: s.trapRoom }],
    ),
    proof: proof(
      s,
      t(`防犯カメラ映像・${s.trapRoom}`, `CCTV: ${s.trapRoom}`),
      t(`解析結果：${s.preTime}〜${s.afterTime}の間、${s.trapRoom}は無人で、人影は一切映っていない。`, `From ${s.preTime} to ${s.afterTime} the ${s.trapRoom} was empty. Not a soul on camera.`),
      [{ type: 'emptyRoom', room: s.trapRoom }],
      { suspectIds: [] },
    ),
    retort: t('私があの部屋にいなかったと、どうして言い切れる？', 'How can you be sure I was not in that room?'),
    title: t('無人の部屋の虚偽アリバイ', 'The empty-room alibi'),
    explanation: t(`${s.culprit.name}は「${s.trapRoom}にいた」と証言したが、同じ時刻の部屋は無人だった。`, `${s.culprit.name} claimed to be in the ${s.trapRoom}, but the room was empty at that time.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「${s.crimeTime}頃は${s.witnessRoom}で${s.witness.name}と二人で話し込んでいた。」`, `"Around ${s.crimeTime} I was in the ${s.witnessRoom}, deep in conversation with ${s.witness.name}."`),
      [{ type: 'at', who: s.culprit.id, room: s.witnessRoom }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    proof: proof(
      s,
      t(`${s.witness.name}の証言`, `${s.witness.name}'s statement`),
      t(`「${s.crimeTime}頃は${s.witnessRoom}にいたけど、ずっと一人きりだった。誰とも会っていない。」`, `"I was in the ${s.witnessRoom} around ${s.crimeTime}, completely alone. I saw nobody."`),
      [{ type: 'alone', who: s.witness.id, room: s.witnessRoom }],
      { kind: 'testimony', suspectIds: [s.witness.id] },
    ),
    retort: t('私は一人じゃなかった。話し相手がいたんだ！', 'I was not alone. I had company!'),
    title: t('同伴証言の食い違い', 'The companion who never was'),
    explanation: t(`${s.culprit.name}は「${s.witness.name}と話していた」と主張したが、${s.witness.name}は一人だったと否定している。`, `${s.culprit.name} claimed to be talking with ${s.witness.name}, but ${s.witness.name} was alone.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「事件の夜、${s.crimeRoom}の電子錠には一度も触れていない。」`, `"I never touched the lock on the ${s.crimeRoom} that night."`),
      [{ type: 'didNot', who: s.culprit.id, deed: 'enterCrimeRoom' }],
    ),
    proof: proof(
      s,
      t(`${s.crimeRoom}・入室ログ`, `${s.crimeRoom} door log`),
      t(`認証記録：${s.preTime}、${s.culprit.name}のIDカードで${s.crimeRoom}の扉が解錠されている。`, `${s.preTime}: the ${s.crimeRoom} door was unlocked with the ID card of ${s.culprit.name}.`),
      [{ type: 'did', who: s.culprit.id, deed: 'enterCrimeRoom' }],
      { timestamp: s.preTime },
    ),
    retort: t('あの扉を開けたという証拠でもあるのか？', 'Where is your proof that I opened that door?'),
    title: t('隠された入室記録', 'The hidden door record'),
    explanation: t(`${s.culprit.name}は「鍵に触れていない」と嘘をついたが、${s.preTime}の解錠記録が残っていた。`, `${s.culprit.name} lied about the lock. It recorded an unlock at ${s.preTime}.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「${s.crimeTime}は通信圏外の${s.trapRoom}にいた。携帯も端末も一切使っていない。」`, `"At ${s.crimeTime} I was in the ${s.trapRoom}, out of signal. I did not use any device."`),
      [
        { type: 'at', who: s.culprit.id, room: s.trapRoom },
        { type: 'didNot', who: s.culprit.id, deed: 'useDevice' },
      ],
    ),
    proof: proof(
      s,
      t('館内Wi-Fi・接続ログ', 'Wi-Fi connection log'),
      t(`通信記録：${s.crimeTime}に${s.culprit.name}の端末が${s.crimeRoom}の中継器へ接続し、操作されている。`, `At ${s.crimeTime} the phone of ${s.culprit.name} joined the ${s.crimeRoom} access point and was actively used.`),
      [
        { type: 'at', who: s.culprit.id, room: s.crimeRoom },
        { type: 'did', who: s.culprit.id, deed: 'useDevice' },
      ],
    ),
    retort: t('端末なんて触っていない。機械にでも聞いてみろ！', 'I never touched my phone. Go ask the machines!'),
    title: t('通信ログの矛盾', 'The network never lies'),
    explanation: t(`${s.culprit.name}は「端末を使っていない」と証言したが、${s.crimeTime}に${s.crimeRoom}で通信していた。`, `${s.culprit.name} claimed no device use, yet was online in the ${s.crimeRoom} at ${s.crimeTime}.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「${s.crimeTime}ちょうどに、内線で${s.witness.name}へ電話をかけて話していた。」`, `"At exactly ${s.crimeTime} I called ${s.witness.name} on the house phone and we talked."`),
      [{ type: 'did', who: s.culprit.id, deed: 'callWitness' }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    proof: proof(
      s,
      t('内線の発着信履歴', 'House phone records'),
      t(`交換機記録：${s.preTime}〜${s.afterTime}の間、${s.culprit.name}から${s.witness.name}への発信は一件もない。`, `From ${s.preTime} to ${s.afterTime}, not a single call went from ${s.culprit.name} to ${s.witness.name}.`),
      [{ type: 'didNot', who: s.culprit.id, deed: 'callWitness' }],
      { suspectIds: [s.culprit.id, s.witness.id] },
    ),
    retort: t('電話していた人間に、犯行などできるはずがない！', 'A person on the phone cannot commit a murder!'),
    title: t('存在しない内線通話', 'The call that never happened'),
    explanation: t(`${s.culprit.name}が語った電話は、交換機の記録に残っていなかった。`, `The phone call ${s.culprit.name} described does not exist in the records.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t('「今夜は被害者と一度も顔を合わせていない。」', '"I did not see the victim even once tonight."'),
      [{ type: 'didNot', who: s.culprit.id, deed: 'metVictim' }],
    ),
    proof: proof(
      s,
      t('来客が撮った集合写真', 'A guest\'s group photo'),
      t(`撮影${s.preTime}。写真の奥に、被害者と言い争う${s.culprit.name}がはっきり写っている。`, `Taken at ${s.preTime}. In the background, ${s.culprit.name} is clearly arguing with the victim.`),
      [{ type: 'did', who: s.culprit.id, deed: 'metVictim' }],
      { timestamp: s.preTime },
    ),
    retort: t('あの人とは今夜、顔も合わせていないんだ！', 'I never even saw them tonight!'),
    title: t('写り込んだ口論', 'Caught in the background'),
    explanation: t(`${s.culprit.name}は「会っていない」と言ったが、${s.preTime}に被害者と口論していた。`, `${s.culprit.name} denied any contact, but was arguing with the victim at ${s.preTime}.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t('「被害者の金庫なんて開けたことがない。番号も知らないよ。」', '"I have never opened the victim\'s safe. I do not even know the code."'),
      [{ type: 'didNot', who: s.culprit.id, deed: 'openSafe' }],
    ),
    proof: proof(
      s,
      t('金庫の操作履歴', 'Safe access history'),
      t(`${s.preTime}に金庫が解錠された。使われたのは${s.culprit.name}の指紋認証。`, `The safe was opened at ${s.preTime} using the fingerprint of ${s.culprit.name}.`),
      [{ type: 'did', who: s.culprit.id, deed: 'openSafe' }],
      { timestamp: s.preTime },
    ),
    retort: t('金になど興味はない。金庫は知りもしない！', 'Money means nothing to me. I know no safe!'),
    title: t('金庫は覚えていた', 'The safe remembers'),
    explanation: t(`${s.culprit.name}は金庫を知らないふりをしたが、本人の指紋で開いていた。`, `${s.culprit.name} played ignorant, but the safe opened to their own fingerprint.`),
  }),
  (s) => ({
    lie: lie(
      s,
      t(`${s.culprit.name}の証言`, `${s.culprit.name}'s statement`),
      t(`「${s.crimeTime}は${s.trapRoom}で暖炉番をしていた。片時も離れていない。」`, `"At ${s.crimeTime} I was tending the heater in the ${s.trapRoom}. I never left it."`),
      [{ type: 'at', who: s.culprit.id, room: s.trapRoom }],
    ),
    proof: proof(
      s,
      t(`${s.trapRoom}・人感センサー`, `${s.trapRoom} motion sensor`),
      t(`${s.preTime}〜${s.afterTime}の間、${s.trapRoom}の人感センサーは一度も反応していない。`, `From ${s.preTime} to ${s.afterTime} the motion sensor in the ${s.trapRoom} never triggered.`),
      [{ type: 'emptyRoom', room: s.trapRoom }],
      { suspectIds: [] },
    ),
    retort: t('私はじっとあの部屋にいた。誰にも否定できないさ。', 'I sat in that room. Nobody can say otherwise.'),
    title: t('反応しないセンサー', 'A silent sensor'),
    explanation: t(`${s.culprit.name}が${s.trapRoom}にいたなら、センサーが反応しないはずがない。`, `If ${s.culprit.name} had been in the ${s.trapRoom}, the sensor could not have stayed silent.`),
  }),
];

const excuse = (s: Scene, body: string, claims: Claim[]): CardDraft =>
  lie(s, t(`${s.culprit.name}の苦しい弁明`, `${s.culprit.name}'s desperate excuse`), body, claims, { kind: 'confession' });

export const EXCUSE_PATTERNS: Pattern[] = [
  (s) => ({
    lie: excuse(
      s,
      t(`「確かに${s.crimeRoom}の近くまでは行った。だが${s.crimeTime}には自分の部屋へ戻って内側から鍵をかけていた！」`, `"Fine, I went near the ${s.crimeRoom}. But by ${s.crimeTime} I was back in my own room with the door locked!"`),
      [{ type: 'at', who: s.culprit.id, room: s.ownRoom }],
    ),
    proof: proof(
      s,
      t('自室ドア・スマートロック履歴', 'Smart lock: private room'),
      t(`記録：${s.culprit.name}が自室に入ったのは${s.afterTime}。${s.crimeTime}の時点では不在だった。`, `${s.culprit.name} entered the room at ${s.afterTime}. At ${s.crimeTime} it was unoccupied.`),
      [{ type: 'notAt', who: s.culprit.id, room: s.ownRoom }],
      { timestamp: s.afterTime },
    ),
    retort: t('その時刻には、もう部屋に籠もっていたんだ！', 'By then I was already shut in my room!'),
    title: t('決定的な時刻の破綻', 'The timeline collapses'),
    explanation: t(`${s.culprit.name}は「${s.crimeTime}に自室にいた」と弁明したが、入室したのは${s.afterTime}だった。`, `${s.culprit.name} claimed to be in their room at ${s.crimeTime}, but only got there at ${s.afterTime}.`),
  }),
  (s) => ({
    lie: excuse(
      s,
      t(`「認めるよ、${s.crimeRoom}を覗いたのは確かだ。だが凶器の${s.weapon}には指一本触れていない！」`, `"I admit I looked into the ${s.crimeRoom}. But I never laid a finger on the ${s.weapon}!"`),
      [{ type: 'didNot', who: s.culprit.id, deed: 'touchWeapon' }],
    ),
    proof: proof(
      s,
      t('鑑識報告・凶器の付着物', 'Forensics: the weapon'),
      t(`鑑定結果：凶器「${s.weapon}」から${s.culprit.name}と一致する指紋を検出。`, `Fingerprints matching ${s.culprit.name} were found on the ${s.weapon}.`),
      [{ type: 'did', who: s.culprit.id, deed: 'touchWeapon' }],
      { timestamp: s.afterTime },
    ),
    retort: t('凶器と私を結ぶものなど、何一つない！', 'Nothing connects me to that weapon!'),
    title: t('凶器との直接的矛盾', 'Prints on the weapon'),
    explanation: t(`${s.culprit.name}は「凶器に触れていない」と言い張ったが、${s.weapon}から本人の指紋が出た。`, `${s.culprit.name} swore they never touched it, yet their prints are on the ${s.weapon}.`),
  }),
  (s) => ({
    lie: excuse(
      s,
      t('「様子を見に行っただけだ。何もしていないから、今夜は一度も着替えていない！」', '"I only went to look. I did nothing, so I have not changed clothes all night!"'),
      [{ type: 'didNot', who: s.culprit.id, deed: 'changeClothes' }],
    ),
    proof: proof(
      s,
      t('洗濯室の回収物', 'Found in the laundry'),
      t(`発見記録：${s.afterTime}、${s.culprit.name}の名札が付いた上着が濡れた状態で回収された。本人はその後、別の服を着ている。`, `${s.afterTime}: a soaking jacket with the name tag of ${s.culprit.name} was recovered. ${s.culprit.name} has worn different clothes since.`),
      [{ type: 'did', who: s.culprit.id, deed: 'changeClothes' }],
      { timestamp: s.afterTime },
    ),
    retort: t('返り血でも見つかったのか？ 私は着のみ着のままだ！', 'Did you find blood? I am wearing what I wore all night!'),
    title: t('消された返り血', 'Washed-away blood'),
    explanation: t(`${s.culprit.name}は「着替えていない」と主張したが、犯行直後に上着を処分していた。`, `${s.culprit.name} claimed not to have changed, but ditched a jacket right after the crime.`),
  }),
  (s) => ({
    lie: excuse(
      s,
      t(`「あの${s.weapon}を用意したのは私じゃない。持ち出す機会すらなかった！」`, `"I did not bring that ${s.weapon}. I never even had a chance to get it!"`),
      [{ type: 'didNot', who: s.culprit.id, deed: 'prepareWeapon' }],
    ),
    proof: proof(
      s,
      t('備品の持ち出し台帳', 'Inventory sign-out sheet'),
      t(`台帳の記録：凶器「${s.weapon}」を昼のうちに持ち出した署名は${s.culprit.name}のもの。`, `The ${s.weapon} was signed out that afternoon, in the handwriting of ${s.culprit.name}.`),
      [{ type: 'did', who: s.culprit.id, deed: 'prepareWeapon' }],
      { timestamp: s.afterTime },
    ),
    retort: t('これは突発的な事故だ。前もって準備などしていない！', 'It was a sudden accident. I prepared nothing!'),
    title: t('用意された凶器', 'Premeditation'),
    explanation: t(`${s.culprit.name}は自分で凶器を持ち出していた。突発的な犯行ではない。`, `${s.culprit.name} took the weapon in advance. This was planned.`),
  }),
  (s) => ({
    lie: excuse(
      s,
      t('「駆けつけた時にはもう倒れていた。被害者とは一言も話していない！」', '"They were already down when I got there. We never exchanged a word!"'),
      [{ type: 'didNot', who: s.culprit.id, deed: 'talkVictim' }],
    ),
    proof: proof(
      s,
      t('被害者のボイスメモ', 'The victim\'s voice memo'),
      t(`復元した音声：被害者が「やめろ」と叫び、${s.culprit.name}の声がそれに言い返している。`, `Recovered audio: the victim shouts "Stop," and the voice of ${s.culprit.name} answers back.`),
      [{ type: 'did', who: s.culprit.id, deed: 'talkVictim' }],
      { timestamp: s.afterTime },
    ),
    retort: t('私が着いた時には、口もきけない状態だったんだ！', 'When I arrived they could not speak at all!'),
    title: t('最後の会話', 'The last conversation'),
    explanation: t(`被害者のボイスメモに、${s.culprit.name}との最後の言い争いが残っていた。`, `The voice memo captured the final argument with ${s.culprit.name}.`),
  }),
  (s) => ({
    lie: excuse(
      s,
      t('「この手の傷は夕食の支度で切ったものだ。事件とは関係ない！」', '"I cut my hand while preparing dinner. It has nothing to do with this!"'),
      [{ type: 'did', who: s.culprit.id, deed: 'hurtAtDinner' }],
    ),
    proof: proof(
      s,
      t('夕食後の記念写真', 'After-dinner photo'),
      t(`夕食後の写真：${s.culprit.name}の両手には傷も絆創膏も一切ない。`, `In a photo taken after dinner, the hands of ${s.culprit.name} have no cut and no bandage.`),
      [{ type: 'didNot', who: s.culprit.id, deed: 'hurtAtDinner' }],
      { timestamp: s.afterTime },
    ),
    retort: t('この傷は事件の前からあった。そうに決まっている！', 'I had this wound before any of it happened!'),
    title: t('傷ができた本当の時刻', 'When the cut really happened'),
    explanation: t(`夕食の時点で${s.culprit.name}の手は無傷。傷は犯行の時にできたものだ。`, `The hands of ${s.culprit.name} were unhurt after dinner. The wound came from the attack.`),
  }),
];
