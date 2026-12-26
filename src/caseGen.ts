import { SETTINGS, SUSPECT_POOL } from './data';
import type { CaseData, ContradictionPair, EvidenceCard, PerkId, Suspect } from './types';

export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: readonly T[]): T[];
}

export function createRng(seed: number): Rng {
  let state = (seed >>> 0) || 1;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

export function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dailySeedFromDate(dateStr: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 89999) + 10000;
}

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
  const preTime = shiftMinutes(crimeTime, -4);
  const afterTime = shiftMinutes(crimeTime, 12);

  const rooms = rng.shuffle(setting.rooms);
  const crimeRoom = rooms[0];
  const otherRooms = rooms.slice(1); // 5 distinct non-crime rooms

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

  // Reserve otherRooms[4] for empty-room / forgery tricks so no innocent occupies it
  const safeRooms = otherRooms.slice(0, 4);
  const emptyTrapRoom = otherRooms[4];

  const suspectRoom = new Map<string, string>();
  const innocents = suspects.filter((s) => !s.isCulprit);
  innocents.forEach((s, i) => {
    suspectRoom.set(s.id, safeRooms[i % safeRooms.length]);
  });

  const cards: EvidenceCard[] = [];
  const contradictions: ContradictionPair[] = [];
  let cardSeq = 1;

  const pushCard = (
    c: Omit<EvidenceCard, 'id' | 'x' | 'y' | 'rot' | 'solved'>,
  ): EvidenceCard => {
    const card: EvidenceCard = {
      ...c,
      id: `c${cardSeq++}`,
      x: 50,
      y: 50,
      rot: Number(((rng.next() - 0.5) * 4.2).toFixed(2)),
      solved: false,
    };
    cards.push(card);
    return card;
  };

  // --- Layer 1: Culprit's Initial Lie or Forged Evidence ---
  // Case 4, 5, and Daily always prioritize Forged Evidence (or high chance)
  const useForgery = isDaily || caseNum >= 4;
  const pattern = useForgery ? 4 : rng.int(0, 3);
  const witness = pureInnocents[0];
  const witnessRoom = suspectRoom.get(witness.id) ?? safeRooms[0];

  let l1LieCard: EvidenceCard;
  let l1ProofCard: EvidenceCard;
  let l1Title: string;
  let l1Explain: string;
  let l1Tag: ContradictionPair['tag'] = 'alibi';

  if (pattern === 4) {
    l1Tag = 'forgery';
    l1LieCard = pushCard({
      kind: 'forged',
      title: `提出証拠・${emptyTrapRoom}カメラ映像`,
      body: `【${culprit.name}提出データ】${crimeTime}の${emptyTrapRoom}映像。${culprit.name}が一人で読書している姿が映っている。`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: true,
      isForged: true,
    });
    l1ProofCard = pushCard({
      kind: 'evidence',
      title: `設備保守・電源停止ログ`,
      body: `管理システム記録：${preTime}〜${afterTime}の間、${emptyTrapRoom}の監視カメラは定期点検のため完全に電源断（録画不可）だった。`,
      timestamp: crimeTime,
      suspectIds: [],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    l1Title = '改ざんされたアリバイ映像';
    l1Explain = `${culprit.name}が提出した録画データは偽造だった！同時刻、${emptyTrapRoom}のカメラは電源が切れていた。`;
  } else if (pattern === 0) {
    l1LieCard = pushCard({
      kind: 'testimony',
      title: `${culprit.name}の証言`,
      body: `「${crimeTime}頃は${emptyTrapRoom}で一人静かに過ごしていた。${crimeRoom}には近づいてもいない。」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    l1ProofCard = pushCard({
      kind: 'evidence',
      title: `防犯カメラ映像・${emptyTrapRoom}`,
      body: `解析結果：${preTime}〜${afterTime}の間、${emptyTrapRoom}の室内は完全に無人で人影は一切映っていない。`,
      timestamp: crimeTime,
      suspectIds: [],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    l1Title = '無人の部屋の虚偽アリバイ';
    l1Explain = `${culprit.name}は「${emptyTrapRoom}にいた」と証言したが、同時刻の防犯カメラは無人だった。`;
  } else if (pattern === 1) {
    l1LieCard = pushCard({
      kind: 'testimony',
      title: `${culprit.name}の証言`,
      body: `「${crimeTime}頃は${witnessRoom}で${witness.name}と二人で話し込んでいたはずだ。」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id, witness.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    l1ProofCard = pushCard({
      kind: 'testimony',
      title: `${witness.name}の証言`,
      body: `「${crimeTime}頃は${witnessRoom}にいたのは確かだが、ずっと一人きりだった。誰とも会っていない。」`,
      timestamp: crimeTime,
      suspectIds: [witness.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    l1Title = '同伴証言の食い違い';
    l1Explain = `${culprit.name}は「${witness.name}と話していた」と主張したが、${witness.name}は一人だったと否定している。`;
  } else if (pattern === 2) {
    l1LieCard = pushCard({
      kind: 'testimony',
      title: `${culprit.name}の証言`,
      body: `「事件当夜、${crimeRoom}の電子錠も合鍵も一度たりとも触れていない。」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    l1ProofCard = pushCard({
      kind: 'evidence',
      title: `${crimeRoom}・入室電子ログ`,
      body: `認証記録：${preTime}、${culprit.name}の個人IDカードによって${crimeRoom}の扉が解錠されている。`,
      timestamp: preTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    l1Title = '隠された入室記録';
    l1Explain = `${culprit.name}は「${crimeRoom}の鍵に触れていない」と嘘をついたが、${preTime}の解錠ログが残っていた。`;
  } else {
    l1LieCard = pushCard({
      kind: 'testimony',
      title: `${culprit.name}の証言`,
      body: `「${crimeTime}は通信圏外の${emptyTrapRoom}にいた。携帯も端末も一切触っていない。」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    l1ProofCard = pushCard({
      kind: 'evidence',
      title: `館内Wi-Fi・中継器接続ログ`,
      body: `通信記録：${crimeTime}ちょうどに${culprit.name}の端末が${crimeRoom}の中継アンテナへ自動接続している。`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    l1Title = '通信ログの矛盾';
    l1Explain = `${culprit.name}は「圏外で端末を触っていない」と証言したが、${crimeTime}に${crimeRoom}のWi-Fiに接続していた。`;
  }

  contradictions.push({
    id: 'ct_l1',
    cardA: l1LieCard.id,
    cardB: l1ProofCard.id,
    title: l1Title,
    explanation: l1Explain,
    targetSuspectId: culprit.id,
    unlocksLayer: 2,
    tag: l1Tag,
    isFatal: false,
    solved: false,
  });

  // --- Layer 2: Culprit's Panicked Follow-up Excuse (Unlocked when L1 is broken) ---
  const l2Variant = rng.int(0, 1);
  let l2ExcuseCard: EvidenceCard;
  let l2FatalCard: EvidenceCard;
  let l2Title: string;
  let l2Explain: string;

  if (l2Variant === 0) {
    l2ExcuseCard = pushCard({
      kind: 'confession',
      title: `${culprit.name}の苦しい弁明`,
      body: `「くそっ…確かに${crimeRoom}の近くまで行ったが、${crimeTime}には自室へ戻って内側から施錠していた！」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 2,
      unlocked: false,
      isLie: true,
    });
    l2FatalCard = pushCard({
      kind: 'evidence',
      title: `自室ドア・スマートロック履歴`,
      body: `システム記録：${culprit.name}の自室が解錠され入室が検知されたのは${afterTime}。犯行時刻${crimeTime}は不在だった。`,
      timestamp: afterTime,
      suspectIds: [culprit.id],
      layer: 2,
      unlocked: false,
      isLie: false,
    });
    l2Title = '決定的な時刻の破綻';
    l2Explain = `${culprit.name}は「${crimeTime}に自室にいた」と弁明したが、自室の入室記録は${afterTime}だった。`;
  } else {
    l2ExcuseCard = pushCard({
      kind: 'confession',
      title: `${culprit.name}の苦しい弁明`,
      body: `「認めるよ、${crimeRoom}を覗いたのは確かだ！だが凶器の${weapon}には指一本触れていない！」`,
      timestamp: crimeTime,
      suspectIds: [culprit.id],
      layer: 2,
      unlocked: false,
      isLie: true,
    });
    l2FatalCard = pushCard({
      kind: 'evidence',
      title: `鑑識報告・凶器付着物`,
      body: `緊急鑑定結果：凶器「${weapon}」のグリップ部分から${culprit.name}と一致する指紋と繊維片を検出。`,
      timestamp: afterTime,
      suspectIds: [culprit.id],
      layer: 2,
      unlocked: false,
      isLie: false,
    });
    l2Title = '凶器との直接的矛盾';
    l2Explain = `${culprit.name}は「凶器に触れていない」と言い張ったが、${weapon}から本人の指紋が検出された。`;
  }

  contradictions.push({
    id: 'ct_l2',
    cardA: l2ExcuseCard.id,
    cardB: l2FatalCard.id,
    title: l2Title,
    explanation: l2Explain,
    targetSuspectId: culprit.id,
    unlocksLayer: 3,
    tag: 'fatal',
    isFatal: true,
    solved: false,
  });

  // --- Optional Accomplice Cover-Up (Case 4+ & Daily) ---
  if (accomplice) {
    const acTrueRoom = suspectRoom.get(accomplice.id) ?? safeRooms[1];
    const acFakeRoom =
      safeRooms.find((r) => r !== acTrueRoom && r !== witnessRoom) ?? safeRooms[0];

    const acLie = pushCard({
      kind: 'testimony',
      title: `${accomplice.name}の証言`,
      body: `「${crimeTime}頃は${culprit.name}と一緒に${acFakeRoom}で書類整理をしていた。アリバイは私が保証する。」`,
      timestamp: crimeTime,
      suspectIds: [accomplice.id, culprit.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    const acProof = pushCard({
      kind: 'evidence',
      title: `${acTrueRoom}・入退室センサー`,
      body: `動線記録：${crimeTime}前後、${accomplice.name}は${acTrueRoom}に単独で滞在。${acFakeRoom}には誰の入室も記録されていない。`,
      timestamp: crimeTime,
      suspectIds: [accomplice.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    contradictions.push({
      id: 'ct_ac',
      cardA: acLie.id,
      cardB: acProof.id,
      title: '共犯者の偽証カバー',
      explanation: `${accomplice.name}は${culprit.name}に頼まれて偽のアリバイを証言していた！実際は${acTrueRoom}に一人でいた。`,
      targetSuspectId: accomplice.id,
      unlocksLayer: 0,
      tag: 'accomplice',
      isFatal: false,
      solved: false,
    });
  }

  // --- Optional Red Herring (Case 3+ & Daily) ---
  if (redHerring) {
    const rhTrueRoom = suspectRoom.get(redHerring.id) ?? safeRooms[1];
    const rhFakeRoom =
      safeRooms.find((r) => r !== rhTrueRoom && r !== witnessRoom) ?? safeRooms[0];

    const rhLie = pushCard({
      kind: 'testimony',
      title: `${redHerring.name}の証言`,
      body: `「${crimeTime}は${rhFakeRoom}で休憩していた。${rhTrueRoom}には用事がないので行っていない。」`,
      timestamp: crimeTime,
      suspectIds: [redHerring.id],
      layer: 1,
      unlocked: true,
      isLie: true,
    });
    const rhProof = pushCard({
      kind: 'evidence',
      title: `${rhTrueRoom}・廊下センサー記録`,
      body: `通行ログ：${crimeTime}に${redHerring.name}が${rhTrueRoom}へ入室し、15分間滞在した記録がある。`,
      timestamp: crimeTime,
      suspectIds: [redHerring.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
    contradictions.push({
      id: 'ct_rh',
      cardA: rhLie.id,
      cardB: rhProof.id,
      title: '隠し事の露見（無実）',
      explanation: `${redHerring.name}は私的な理由で${rhTrueRoom}にいたことを隠していただけだった。犯行現場${crimeRoom}には関与していない（白）。`,
      targetSuspectId: redHerring.id,
      unlocksLayer: 0,
      clearsSuspectId: redHerring.id,
      tag: 'redherring',
      isFatal: false,
      solved: false,
    });
  }

  // --- Innocent Testimonies (Truthful, guaranteed non-contradictory) ---
  for (const s of pureInnocents) {
    if (pattern === 1 && s.id === witness.id) continue;
    const room = suspectRoom.get(s.id) ?? safeRooms[0];
    pushCard({
      kind: 'testimony',
      title: `${s.name}の証言`,
      body: `「${crimeTime}頃は${room}にいたよ。物音も聞いていないし、${crimeRoom}の方角には行っていない。」`,
      timestamp: crimeTime,
      suspectIds: [s.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
  }

  // --- Corroborating Evidence Card ---
  const corrobTarget = pureInnocents[pureInnocents.length - 1];
  const corrobRoom = suspectRoom.get(corrobTarget.id) ?? safeRooms[0];
  pushCard({
    kind: 'evidence',
    title: `被害者のメモ・現場状況`,
    body: `現場は${crimeRoom}。凶器は「${weapon}」と断定。なお同時刻、${corrobRoom}の照明が点灯していた記録あり。`,
    timestamp: crimeTime,
    suspectIds: [corrobTarget.id],
    layer: 1,
    unlocked: true,
    isLie: false,
  });

  // --- Perk Hooks ---
  if (perks.includes('autoclear') && pureInnocents.length > 0) {
    pureInnocents[pureInnocents.length - 1].cleared = true;
  }

  if (perks.includes('backup') && pureInnocents.length > 0) {
    const backed = pureInnocents[0];
    const bRoom = suspectRoom.get(backed.id) ?? safeRooms[0];
    pushCard({
      kind: 'evidence',
      title: `鑑識応援レポート`,
      body: `【応援解析】${backed.name}の靴底から${bRoom}特有の塵のみ検出。${crimeRoom}の痕跡はゼロ。`,
      timestamp: crimeTime,
      suspectIds: [backed.id],
      layer: 1,
      unlocked: true,
      isLie: false,
    });
  }

  layoutBoardCards(cards, rng);

  const baseTurns = isDaily ? 8 : 5 + caseNum;
  const maxTurns = baseTurns + (perks.includes('lockdown') ? 2 : 0);

  return {
    caseNum,
    seed: caseSeed,
    settingTitle: setting.title,
    settingDesc: setting.desc,
    victimName,
    crimeTime,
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

export function layoutBoardCards(cards: EvidenceCard[], rng?: Rng): void {
  const unlocked = cards.filter((c) => c.unlocked);
  const cols = unlocked.length <= 6 ? 3 : 4;
  const rows = Math.max(2, Math.ceil(unlocked.length / cols));

  unlocked.forEach((c, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const baseX = ((col + 0.5) / cols) * 86 + 7;
    const baseY = ((row + 0.5) / rows) * 78 + 11;
    const jx = rng ? (rng.next() - 0.5) * 3.0 : 0;
    const jy = rng ? (rng.next() - 0.5) * 3.0 : 0;
    c.x = Number(Math.max(8, Math.min(92, baseX + jx)).toFixed(2));
    c.y = Number(Math.max(12, Math.min(88, baseY + jy)).toFixed(2));
  });
}
