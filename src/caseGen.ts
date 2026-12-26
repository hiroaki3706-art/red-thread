import { SETTINGS, SUSPECT_POOL } from './data';
import { t } from './i18n';
import { DECOY_PATTERNS } from './logic/decoys';
import { CONFESSIONS } from './logic/motives';
import { ALIBI_PATTERNS, EXCUSE_PATTERNS, FORGERY_PATTERNS } from './logic/patterns';
import type { CardDraft, PairDraft, Scene } from './logic/patterns';
import { createRng } from './rng';
import type { Rng } from './rng';
import type { CaseData, ContradictionPair, EvidenceCard, PerkId, Suspect } from './types';

const CRIME_TIMES = ['21:30', '22:00', '22:30', '23:15', '00:10'] as const;

function shiftMinutes(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + deltaMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function generateCase(
  caseNum: number,
  runSeed: number,
  perks: PerkId[],
  opts?: { isDaily?: boolean; dailyDate?: string },
): CaseData {
  const isDaily = Boolean(opts?.isDaily);
  const caseSeed = (runSeed * 31 + caseNum * 9973) >>> 0;
  const rng = createRng(caseSeed);

  const settingIdx = isDaily ? rng.int(0, SETTINGS.length - 1) : (caseNum - 1) % SETTINGS.length;
  const setting = SETTINGS[settingIdx];
  const victimName = rng.pick(setting.victims);
  const weapon = rng.pick(setting.weapons);
  const crimeTime = rng.pick(CRIME_TIMES);
  const plainVictim = victimName.split(/（| \(/)[0];
  const preTime = shiftMinutes(crimeTime, -4);
  const afterTime = shiftMinutes(crimeTime, 12);

  const [crimeRoom, trapRoom, spareRoom, ...innocentRooms] = rng.shuffle(setting.rooms);

  const suspectCount = isDaily ? 5 : caseNum <= 2 ? 4 : caseNum <= 4 ? 5 : 6;
  const chosenTemplates = rng.shuffle(SUSPECT_POOL).slice(0, suspectCount);
  const culpritIdx = rng.int(0, suspectCount - 1);
  const innocentIndices = chosenTemplates
    .map((_, idx) => idx)
    .filter((idx) => idx !== culpritIdx);

  const useRedHerring = isDaily || caseNum >= 3;
  const useAccomplice = isDaily || caseNum >= 4;
  const redHerringIdx = useRedHerring ? innocentIndices[0] : -1;
  const accompliceIdx = useAccomplice && innocentIndices.length >= 2 ? innocentIndices[1] : -1;

  const suspects: Suspect[] = chosenTemplates.map((tpl, idx) => ({
    id: `s${idx}`,
    name: tpl.name,
    role: tpl.role,
    color: tpl.color,
    initials: tpl.initials,
    styleIdx: tpl.styleIdx,
    isCulprit: idx === culpritIdx,
    isRedHerring: idx === redHerringIdx,
    isAccomplice: idx === accompliceIdx,
    cleared: false,
    brokenCount: 0,
  }));

  const culprit = suspects[culpritIdx];
  const redHerring = redHerringIdx >= 0 ? suspects[redHerringIdx] : null;
  const accomplice = accompliceIdx >= 0 ? suspects[accompliceIdx] : null;
  const pureInnocents = suspects.filter((s) => !s.isCulprit && !s.isRedHerring && !s.isAccomplice);

  // 無実の人には全員ちがう部屋を割り当てる（偶然の食い違いを作らないため）
  const suspectRoom = new Map<string, string>(
    suspects.filter((s) => !s.isCulprit).map((s, i) => [s.id, innocentRooms[i]]),
  );
  const roomOf = (s: Suspect): string => suspectRoom.get(s.id) as string;

  const cards: EvidenceCard[] = [];
  const contradictions: ContradictionPair[] = [];

  const pushCard = (draft: CardDraft, layer = 1): EvidenceCard => {
    const card: EvidenceCard = {
      ...draft,
      id: `c${cards.length + 1}`,
      layer,
      unlocked: layer === 1,
      x: 50,
      y: 50,
      rot: Number(((rng.next() - 0.5) * 4.2).toFixed(2)),
      solved: false,
    };
    cards.push(card);
    return card;
  };

  const pushPair = (
    pair: PairDraft,
    meta: Pick<ContradictionPair, 'id' | 'targetSuspectId' | 'unlocksLayer' | 'tag'> &
      Partial<Pick<ContradictionPair, 'isFatal' | 'clearsSuspectId'>>,
    layer = 1,
  ): void => {
    contradictions.push({
      isFatal: false,
      ...meta,
      cardA: pushCard(pair.lie, layer).id,
      cardB: pushCard(pair.proof, layer).id,
      title: pair.title,
      explanation: pair.explanation,
      retort: pair.retort,
      solved: false,
    });
  };

  const witness = pureInnocents[0];
  const scene: Scene = {
    culprit,
    witness,
    witnessRoom: roomOf(witness),
    crimeRoom,
    trapRoom,
    ownRoom: t('犯人の自室', "culprit's room"),
    weapon,
    crimeTime,
    preTime,
    afterTime,
  };

  // 第1層：犯人の最初の嘘。後半とデイリーは偽造証拠になる
  const useForgery = isDaily || caseNum >= 4;
  const firstPattern = rng.pick(useForgery ? FORGERY_PATTERNS : ALIBI_PATTERNS);
  const first = firstPattern(scene);
  pushPair(first, {
    id: 'ct_l1',
    targetSuspectId: culprit.id,
    unlocksLayer: 2,
    tag: useForgery ? 'forgery' : 'alibi',
  });

  // 第2層：第1層を崩すと出てくる弁明
  pushPair(
    rng.pick(EXCUSE_PATTERNS)(scene),
    { id: 'ct_l2', targetSuspectId: culprit.id, unlocksLayer: 3, tag: 'fatal', isFatal: true },
    2,
  );

  const testimony = (s: Suspect, body: string, extra: Partial<CardDraft>): CardDraft => ({
    kind: 'testimony',
    title: t(`${s.name}の証言`, `${s.name}'s statement`),
    body,
    timestamp: crimeTime,
    suspectIds: [s.id],
    isLie: false,
    claims: [],
    ...extra,
  });

  if (accomplice) {
    const room = roomOf(accomplice);
    pushPair(
      {
        lie: testimony(
          accomplice,
          t(
            `「${crimeTime}頃は${culprit.name}と一緒に${trapRoom}にいた。アリバイは私が保証する。」`,
            `"Around ${crimeTime} I was with ${culprit.name} in the ${trapRoom}. I can vouch for that."`,
          ),
          {
            suspectIds: [accomplice.id, culprit.id],
            isLie: true,
            claims: [
              { type: 'at', who: accomplice.id, room: trapRoom },
              { type: 'at', who: culprit.id, room: trapRoom },
            ],
          },
        ),
        proof: {
          kind: 'evidence',
          title: t(`${room}・入退室センサー`, `${room} entry sensor`),
          body: t(
            `動線記録：${preTime}〜${afterTime}の間、${accomplice.name}は${room}から一歩も出ていない。`,
            `From ${preTime} to ${afterTime}, ${accomplice.name} never left the ${room}.`,
          ),
          timestamp: crimeTime,
          suspectIds: [accomplice.id],
          isLie: false,
          claims: [{ type: 'at', who: accomplice.id, room }],
        },
        title: t('共犯者の偽証カバー', 'The false cover'),
        explanation: t(
          `${accomplice.name}は${culprit.name}に頼まれて偽のアリバイを証言していた。実際は${room}にいた。`,
          `${accomplice.name} lied for ${culprit.name}. In truth they were in the ${room}.`,
        ),
      },
      { id: 'ct_ac', targetSuspectId: accomplice.id, unlocksLayer: 0, tag: 'accomplice' },
    );
  }

  if (redHerring) {
    const room = roomOf(redHerring);
    pushPair(
      {
        lie: testimony(
          redHerring,
          t(
            `「${crimeTime}は${spareRoom}で休憩していた。${room}には用がないので行っていない。」`,
            `"At ${crimeTime} I was resting in the ${spareRoom}. I had no reason to go to the ${room}."`,
          ),
          {
            isLie: true,
            claims: [
              { type: 'at', who: redHerring.id, room: spareRoom },
              { type: 'notAt', who: redHerring.id, room },
            ],
          },
        ),
        proof: {
          kind: 'evidence',
          title: t(`${room}・廊下センサー記録`, `${room} corridor sensor`),
          body: t(
            `通行記録：${crimeTime}に${redHerring.name}が${room}へ入り、15分間滞在している。`,
            `At ${crimeTime}, ${redHerring.name} entered the ${room} and stayed 15 minutes.`,
          ),
          timestamp: crimeTime,
          suspectIds: [redHerring.id],
          isLie: false,
          claims: [{ type: 'at', who: redHerring.id, room }],
        },
        title: t('隠し事の露見（無実）', 'A secret, but innocent'),
        explanation: t(
          `${redHerring.name}は私的な理由で${room}にいたことを隠していただけだった。${crimeRoom}の犯行には関与していない（白）。`,
          `${redHerring.name} was only hiding a private visit to the ${room}. Nothing to do with the ${crimeRoom} (cleared).`,
        ),
      },
      {
        id: 'ct_rh',
        targetSuspectId: redHerring.id,
        unlocksLayer: 0,
        clearsSuspectId: redHerring.id,
        tag: 'redherring',
      },
    );
  }

  // 無実の人の本当の証言（同伴の嘘を否定するカードがある場合、証人は重複させない）
  const witnessAlreadyTestified = cards.some((c) => !c.isLie && c.kind === 'testimony' && c.suspectIds[0] === witness.id);
  for (const s of pureInnocents) {
    if (s === witness && witnessAlreadyTestified) continue;
    const room = roomOf(s);
    pushCard(
      testimony(
        s,
        t(
          `「${crimeTime}頃は${room}にいたよ。物音も聞いていないし、${crimeRoom}の方には行っていない。」`,
          `"I was in the ${room} around ${crimeTime}. I heard nothing and never went toward the ${crimeRoom}."`,
        ),
        {
          claims: [
            { type: 'at', who: s.id, room },
            { type: 'notAt', who: s.id, room: crimeRoom },
          ],
        },
      ),
    );
  }

  const corrobTarget = pureInnocents[pureInnocents.length - 1];
  pushCard({
    kind: 'evidence',
    title: t('現場の状況メモ', 'Scene report'),
    body: t(
      `現場は${crimeRoom}。凶器は「${weapon}」と断定。同じ時刻、${roomOf(corrobTarget)}の照明が点いていた記録あり。`,
      `Scene: the ${crimeRoom}. Weapon: ${weapon}. Lights in the ${roomOf(corrobTarget)} were on at that hour.`,
    ),
    timestamp: crimeTime,
    suspectIds: [corrobTarget.id],
    isLie: false,
    claims: [],
  });

  // 読まないと見抜けないように、怪しいだけのカードを後半ほど多く混ぜる
  const decoyCount = isDaily ? 3 : Math.min(3, Math.ceil((caseNum + 1) / 2));
  const decoyRooms = setting.rooms.filter((r) => r !== crimeRoom);
  const decoyTargets = rng.shuffle(suspects);
  rng.shuffle(DECOY_PATTERNS)
    .slice(0, decoyCount)
    .forEach((decoy, i) => {
      pushCard(decoy({ suspect: decoyTargets[i], room: rng.pick(decoyRooms), victim: plainVictim }));
    });

  if (perks.includes('autoclear')) corrobTarget.cleared = true;

  if (perks.includes('backup')) {
    const room = roomOf(witness);
    pushCard({
      kind: 'evidence',
      title: t('鑑識の応援レポート', 'Forensic backup report'),
      body: t(
        `【応援解析】${witness.name}の靴底から${room}特有の塵だけを検出。${crimeRoom}の痕跡はゼロ。`,
        `The shoes of ${witness.name} carry dust from the ${room} only. No trace of the ${crimeRoom}.`,
      ),
      timestamp: crimeTime,
      suspectIds: [witness.id],
      isLie: false,
      claims: [{ type: 'notAt', who: witness.id, room: crimeRoom }],
    });
  }

  layoutBoardCards(cards, rng);

  const confession = rng.pick(CONFESSIONS).replace('{victim}', plainVictim);

  const baseTurns = isDaily ? 8 : 5 + caseNum;
  const maxTurns = baseTurns + (perks.includes('lockdown') ? 2 : 0);

  return {
    caseNum,
    seed: caseSeed,
    settingTitle: setting.title,
    settingDesc: setting.desc,
    victimName,
    crimeTime,
    confession,
    crimeRoom,
    weapon,
    suspects,
    cards,
    contradictions,
    notes: [],
    isDaily,
    dailyDate: opts?.dailyDate,
    maxTurns,
    turnsLeft: maxTurns,
    wrongLinksThisCase: 0,
    perkUsedThisCase: {},
    highlightedHintCardId: null,
  };
}

export function boardColumns(unlockedCount: number): number {
  return unlockedCount <= 6 ? 3 : 4;
}

export function boardRows(unlockedCount: number): number {
  return Math.max(2, Math.ceil(unlockedCount / boardColumns(unlockedCount)));
}

export function layoutBoardCards(cards: EvidenceCard[], rng?: Rng): void {
  const unlocked = cards.filter((c) => c.unlocked);
  // 生成順のままだと嘘と証拠が隣り合うので、並びを混ぜる
  const order = rng ? rng.shuffle(unlocked) : unlocked;
  const cols = boardColumns(order.length);
  const rows = boardRows(order.length);

  order.forEach((c, idx) => {
    const jx = rng ? (rng.next() - 0.5) * 2 : 0;
    const jy = rng ? (rng.next() - 0.5) * 2 : 0;
    c.x = Number(((((idx % cols) + 0.5) / cols) * 96 + 2 + jx).toFixed(2));
    c.y = Number((((Math.floor(idx / cols) + 0.5) / rows) * 92 + 5 + jy).toFixed(2));
  });
}
