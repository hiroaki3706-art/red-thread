import './style.css';
import { isMuted, sfx, toggleMute } from './audio';
import {
  createRng,
  dailySeedFromDate,
  generateCase,
  layoutBoardCards,
  todayDateStr,
} from './caseGen';
import { ACHIEVEMENTS, PERKS, suspectSvg } from './data';
import type {
  AchievementId,
  CaseData,
  ContradictionPair,
  EvidenceCard,
  MetaStats,
  PerkId,
  RunState,
  StickyNote,
  Suspect,
} from './types';

type Screen = 'title' | 'board' | 'perkDraft' | 'caseClear' | 'runEnd';
type DragMode = 'none' | 'thread' | 'moveCard' | 'moveNote';

const META_KEY = 'redthread-meta';
const RUN_KEY = 'redthread-run';
const TOTAL_CASES = 5;

const app = document.getElementById('app') as HTMLElement;

let screen: Screen = 'title';
let meta: MetaStats = loadMeta();
let run: RunState | null = null;
let selectedCardId: string | null = null;
let filterSuspectId: string | null = null;
let showAccuseModal = false;
let showBriefModal = false;
let showLogModal = false;
let showAchModal = false;
let draftOptions: PerkId[] = [];
let toastMsg = '';
let lastContradiction: ContradictionPair | null = null;
let lastClearedInfo: {
  caseNum: number;
  culprit: Suspect;
  scoreGained: number;
  perfect: boolean;
  turnsBonus: number;
} | null = null;
let seedInput = '';
let newlyUnlockedIds = new Set<string>();
let shakingIds = new Set<string>();
let noteSeq = 1;

// Dragging state
let dragMode: DragMode = 'none';
let dragTargetId: string | null = null;
let dragMoved = false;
let dragPointer = { x: 0, y: 0 };
let dragStartPt = { x: 0, y: 0 };
let dragOrigPct = { x: 50, y: 50 };

function loadMeta(): MetaStats {
  try {
    return {
      runs: 0,
      wins: 0,
      bestScore: 0,
      totalSolved: 0,
      achievements: [],
      dailyClearedDates: [],
      ...JSON.parse(localStorage.getItem(META_KEY) ?? '{}'),
    };
  } catch {
    return { runs: 0, wins: 0, bestScore: 0, totalSolved: 0, achievements: [], dailyClearedDates: [] };
  }
}

function saveMeta(): void {
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function saveRun(): void {
  if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
}

function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    return raw ? (JSON.parse(raw) as RunState) : null;
  } catch {
    return null;
  }
}

function clearSavedRun(): void {
  localStorage.removeItem(RUN_KEY);
}

function showToast(msg: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
  toastMsg = msg;
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => {
    if (toastMsg === msg) toastMsg = '';
    el.remove();
  }, 3200);
}

function unlockAchievement(id: AchievementId): void {
  if (meta.achievements.includes(id)) return;
  meta.achievements.push(id);
  saveMeta();
  sfx.achievement();
  const def = ACHIEVEMENTS[id];
  const el = document.createElement('div');
  el.className = 'ach-toast';
  el.innerHTML = `<span class="ach-ic">${def.icon}</span><div><b>実績解除: ${def.title}</b><small>${def.desc}</small></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function parseSeed(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Math.floor(10000 + Math.random() * 89999);
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) return Math.floor(num) % 1000000;
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
  }
  return (hash % 89999) + 10000;
}

function startNewRun(rawSeed: string, daily = false): void {
  const today = todayDateStr();
  const seed = daily ? dailySeedFromDate(today) : parseSeed(rawSeed);
  meta.runs++;
  saveMeta();
  run = {
    mode: daily ? 'daily' : 'campaign',
    seed,
    caseNum: 1,
    credibility: daily ? 2 : 3,
    maxCredibility: daily ? 2 : 3,
    score: 0,
    perks: [],
    solvedCases: 0,
    perfectCases: 0,
    totalWrongLinks: 0,
    currentCase: generateCase(daily ? 4 : 1, seed, [], {
      isDaily: daily,
      dailyDate: daily ? today : undefined,
    }),
  };
  resetCaseUiState();
  saveRun();
  screen = 'board';
  sfx.reveal();
  render();
}

function resetCaseUiState(): void {
  selectedCardId = null;
  filterSuspectId = null;
  showAccuseModal = false;
  showBriefModal = false;
  showLogModal = false;
  showAchModal = false;
  lastContradiction = null;
  newlyUnlockedIds.clear();
  shakingIds.clear();
}

function getCase(): CaseData | null {
  return run?.currentCase ?? null;
}

function suspectBadge(s: Suspect): { text: string; cls: string } {
  if (s.brokenCount >= 2) return { text: '完全論破', cls: 'fatal' };
  if (s.isAccomplice && s.brokenCount >= 1) return { text: '共犯者', cls: 'accomplice' };
  if (s.brokenCount === 1) return { text: '矛盾あり', cls: 'liar' };
  if (s.cleared) return { text: '白 (アリバイ確認)', cls: 'cleared' };
  return { text: '容疑者', cls: 'neutral' };
}

function attemptLink(cardIdA: string, cardIdB: string): void {
  const c = getCase();
  if (!run || !c || cardIdA === cardIdB) return;

  if (c.turnsLeft <= 0) {
    showToast('残りターンがありません。「犯人を告発する」で結論を下してください！', 'bad');
    sfx.snap();
    return;
  }

  const pair = c.contradictions.find(
    (ct) =>
      !ct.solved &&
      ((ct.cardA === cardIdA && ct.cardB === cardIdB) ||
        (ct.cardA === cardIdB && ct.cardB === cardIdA)),
  );

  selectedCardId = null;

  if (pair) {
    pair.solved = true;
    const cardA = c.cards.find((x) => x.id === pair.cardA);
    const cardB = c.cards.find((x) => x.id === pair.cardB);
    if (cardA) cardA.solved = true;
    if (cardB) cardB.solved = true;

    const targetSuspect = c.suspects.find((s) => s.id === pair.targetSuspectId);
    if (targetSuspect && !pair.clearsSuspectId) {
      targetSuspect.brokenCount++;
    }
    if (pair.clearsSuspectId) {
      const rh = c.suspects.find((s) => s.id === pair.clearsSuspectId);
      if (rh) rh.cleared = true;
      c.turnsLeft = Math.min(c.maxTurns + 4, c.turnsLeft + 1);
    }
    if (pair.tag === 'accomplice') {
      c.turnsLeft = Math.min(c.maxTurns + 4, c.turnsLeft + 1);
      run.score += 50;
      unlockAchievement('expose_accomplice');
    }
    if (pair.tag === 'forgery') {
      unlockAchievement('catch_forgery');
    }

    if (run.perks.includes('interrogate')) {
      c.turnsLeft = Math.min(c.maxTurns + 5, c.turnsLeft + 1);
    }

    if (pair.unlocksLayer > 0) {
      const unlockedNow = c.cards.filter((x) => !x.unlocked && x.layer === pair.unlocksLayer);
      unlockedNow.forEach((x) => {
        x.unlocked = true;
        newlyUnlockedIds.add(x.id);
      });
      layoutBoardCards(c.cards, createRng(c.seed + pair.unlocksLayer * 71));
    }

    c.highlightedHintCardId = null;
    lastContradiction = pair;
    run.score += pair.isFatal ? 300 : 150;
    sfx.contradiction();
    saveRun();
    render();
  } else {
    c.wrongLinksThisCase++;
    run.totalWrongLinks++;
    const absorbedByInstinct =
      run.perks.includes('instinct') && c.wrongLinksThisCase === 1;

    if (!absorbedByInstinct) {
      c.turnsLeft = Math.max(0, c.turnsLeft - 1);
    }

    shakingIds = new Set([cardIdA, cardIdB]);
    sfx.snap();
    showToast(
      absorbedByInstinct
        ? '⚡ 刑事の勘が発動！この誤リンクのターン消費を無効化しました。'
        : '矛盾なし：この2枚の記録は両立します。時刻・場所・証言の食い違いを探してください。',
      'bad',
    );
    saveRun();
    render();
    setTimeout(() => {
      shakingIds.clear();
      document.querySelectorAll('.ev-card.shake').forEach((el) => el.classList.remove('shake'));
    }, 450);
  }
}

function addStickyNote(): void {
  const c = getCase();
  if (!c) return;
  const note: StickyNote = {
    id: `n${Date.now()}_${noteSeq++}`,
    text: '',
    x: 18 + ((c.notes.length * 9) % 55),
    y: 22 + ((c.notes.length * 8) % 45),
    rot: Number((((c.notes.length % 3) - 1) * 2.1).toFixed(1)),
  };
  c.notes.push(note);
  sfx.note();
  unlockAchievement('note_taker');
  saveRun();
  render();
  const ta = document.querySelector<HTMLTextAreaElement>(`[data-note-input="${note.id}"]`);
  ta?.focus();
}

function useActivePerk(perkId: PerkId): void {
  const c = getCase();
  if (!run || !c || c.perkUsedThisCase[perkId]) return;

  if (perkId === 'polygraph') {
    const lieCard = c.cards.find((x) => x.unlocked && x.isLie && !x.solved);
    if (!lieCard) {
      showToast('現在開示されている未解決の「嘘の証言」はありません。', 'info');
      return;
    }
    c.perkUsedThisCase[perkId] = true;
    c.highlightedHintCardId = lieCard.id;
    sfx.reveal();
    showToast(`📟 嘘発見器が反応：「${lieCard.title}」に虚偽反応あり！`, 'good');
    saveRun();
    render();
  } else if (perkId === 'crosscheck') {
    const pair = c.contradictions.find((ct) => {
      if (ct.solved) return false;
      const a = c.cards.find((x) => x.id === ct.cardA);
      const b = c.cards.find((x) => x.id === ct.cardB);
      return Boolean(a?.unlocked && b?.unlocked);
    });
    if (!pair) {
      showToast('照合可能な未解決の矛盾ペアが見つかりません。', 'info');
      return;
    }
    c.perkUsedThisCase[perkId] = true;
    c.highlightedHintCardId = pair.cardB;
    sfx.reveal();
    showToast('⏱️ タイムライン照合：ハイライトされた証拠が矛盾の鍵です！', 'good');
    saveRun();
    render();
  }
}

function accuseSuspect(suspectId: string): void {
  const c = getCase();
  if (!run || !c) return;
  const accused = c.suspects.find((s) => s.id === suspectId);
  if (!accused) return;

  showAccuseModal = false;

  if (accused.isCulprit) {
    const fatalSolved = c.contradictions.every((ct) => !ct.isFatal || ct.solved);
    const perfect = c.wrongLinksThisCase === 0 && fatalSolved;
    const turnsBonus = c.turnsLeft * 50;
    const baseScore = 400 + c.caseNum * 150;
    const mult = run.perks.includes('reputation') ? 1.25 : 1;
    const gained = Math.round((baseScore + turnsBonus + (perfect ? 250 : 0)) * mult);

    run.score += gained;
    run.solvedCases++;
    if (perfect) run.perfectCases++;
    meta.totalSolved++;
    meta.bestScore = Math.max(meta.bestScore, run.score);

    unlockAchievement('first_solve');
    if (perfect) unlockAchievement('perfect_case');

    lastClearedInfo = {
      caseNum: c.caseNum,
      culprit: accused,
      scoreGained: gained,
      perfect,
      turnsBonus,
    };

    sfx.solve();

    if (run.mode === 'daily') {
      if (c.dailyDate && !meta.dailyClearedDates.includes(c.dailyDate)) {
        meta.dailyClearedDates.push(c.dailyDate);
      }
      unlockAchievement('daily_clear');
      meta.wins++;
      saveMeta();
      clearSavedRun();
      screen = 'runEnd';
    } else if (c.caseNum >= TOTAL_CASES) {
      meta.wins++;
      unlockAchievement('full_clear');
      if (run.totalWrongLinks === 0) unlockAchievement('zero_miss_run');
      saveMeta();
      clearSavedRun();
      screen = 'runEnd';
    } else {
      saveMeta();
      screen = 'caseClear';
    }
    saveRun();
    render();
  } else {
    run.credibility = Math.max(0, run.credibility - 1);
    accused.cleared = true;
    sfx.fail();

    if (run.credibility <= 0) {
      meta.bestScore = Math.max(meta.bestScore, run.score);
      saveMeta();
      clearSavedRun();
      screen = 'runEnd';
      render();
    } else {
      saveRun();
      showToast(
        `誤認逮捕！${accused.name}は潔白だった（信頼度 -1 / 残り${run.credibility}）`,
        'bad',
      );
      render();
    }
  }
}

function openPerkDraft(): void {
  if (!run) return;
  const available = (Object.keys(PERKS) as PerkId[]).filter((id) => !run?.perks.includes(id));
  if (available.length === 0) {
    advanceToNextCase();
    return;
  }
  const rng = createRng(run.seed + run.caseNum * 1337);
  draftOptions = rng.shuffle(available).slice(0, 3);
  screen = 'perkDraft';
  render();
}

function pickPerk(perkId: PerkId): void {
  if (!run) return;
  run.perks.push(perkId);
  if (perkId === 'reputation') {
    run.maxCredibility += 1;
    run.credibility = Math.min(run.maxCredibility, run.credibility + 1);
  }
  sfx.reveal();
  advanceToNextCase();
}

function advanceToNextCase(): void {
  if (!run) return;
  run.caseNum++;
  run.currentCase = generateCase(run.caseNum, run.seed, run.perks);
  resetCaseUiState();
  screen = 'board';
  saveRun();
  render();
}

function buildDailyShareText(): string {
  const c = getCase();
  if (!run || !c) return '';
  const solvedCount = c.contradictions.filter((ct) => ct.solved).length;
  const threads = '🔴'.repeat(solvedCount) + '⚪'.repeat(Math.max(0, c.contradictions.length - solvedCount));
  return [
    `🔴 RED THREAD — 本日の特別事件 (${c.dailyDate ?? todayDateStr()})`,
    `事件解決！ スコア: ${run.score} / 残りターン: ${c.turnsLeft}`,
    `論破した矛盾: ${threads} (${solvedCount}/${c.contradictions.length})`,
    `誤リンク: ${c.wrongLinksThisCase}回`,
    `#REDTHREAD`,
  ].join('\n');
}

// ---- HTML Renderers ----

function topBarHtml(): string {
  if (!run) return '';
  const c = run.currentCase;
  const hearts = Array.from({ length: run.maxCredibility }, (_, i) =>
    i < run!.credibility ? '❤️' : '🖤',
  ).join('');
  const label = c?.isDaily
    ? `📅 DAILY (${c.dailyDate}) · ${c.settingTitle}`
    : `CASE ${c?.caseNum ?? run.caseNum}/${TOTAL_CASES} · ${c?.settingTitle ?? ''}`;

  return `<header class="topbar">
    <div class="brand-mini">🔴 RED THREAD</div>
    ${
      c
        ? `<div class="case-badge">${label}</div>
           <div class="stat-pill" title="信頼度（誤認逮捕で減少）">${hearts}</div>
           <div class="stat-pill ${c.turnsLeft <= 1 ? 'danger' : ''}" title="残り調査ターン">⏱️ 残り <b>${c.turnsLeft}</b></div>`
        : ''
    }
    <div class="stat-pill">🏆 ${run.score}</div>
    <button class="btn-ghost" data-act="copyseed" title="シードをコピー">SEED #${run.seed} 📋</button>
    <div class="spacer"></div>
    ${
      screen === 'board'
        ? `<button class="btn-ghost" data-act="addnote" title="付箋メモを追加 (N)">📝 付箋</button>
           <button class="btn-ghost" data-act="log">📜 解明ログ</button>
           <button class="btn-ghost" data-act="brief">📄 事件概要</button>
           <button class="btn-ghost" data-act="align" title="カードを整列 (R)">📐 整列</button>`
        : ''
    }
    <button class="btn-ghost" data-act="mute" title="音声切替 (M)">${isMuted() ? '🔇' : '🔊'}</button>
    <button class="btn-ghost" data-act="home" title="タイトルへ">🏠</button>
  </header>`;
}

function titleHtml(): string {
  const saved = loadRun();
  const today = todayDateStr();
  const dailyDone = meta.dailyClearedDates.includes(today);
  const achCount = meta.achievements.length;
  const achTotal = Object.keys(ACHIEVEMENTS).length;

  return `<div class="title-wrap">
    <div class="title-card">
      <div class="pin-hero">📌</div>
      <div class="kicker">PROCEDURAL DEDUCTION ROGUELITE</div>
      <h1>RED THREAD</h1>
      <p class="subtitle">矛盾を繋ぐ、周回型・捜査ボード推理</p>
      <p class="lead">
        毎回論理生成される5つの密室・殺人事件。<br>
        証言・改ざん証拠・共犯者の嘘に潜む<strong>「矛盾」</strong>を赤い糸で結び、真犯人を暴け。
      </p>
      <div class="seed-row">
        <label for="seedInput">シード値 (任意)</label>
        <input id="seedInput" type="text" placeholder="空欄でランダム生成" value="${seedInput}" maxlength="16" />
      </div>
      <div class="title-actions">
        ${saved ? `<button class="btn-primary big" data-act="resume">▶ 捜査を再開 (${saved.mode === 'daily' ? 'DAILY' : `CASE ${saved.caseNum}/${TOTAL_CASES}`})</button>` : ''}
        <button class="${saved ? 'btn-secondary' : 'btn-primary'} big" data-act="newrun">🔍 新しい捜査を開始</button>
        <button class="btn-daily big" data-act="daily">📅 本日の特別事件 ${dailyDone ? '✅' : ''}</button>
      </div>
      <div class="meta-strip">
        <span>解決事件: <b>${meta.totalSolved}</b>件</span>
        <span>完全制覇: <b>${meta.wins}</b>回</span>
        <span>ハイスコア: <b>${meta.bestScore}</b></span>
        <button class="btn-ghost small" data-act="openach">🏆 実績 (${achCount}/${achTotal})</button>
      </div>
      <div class="how-to">
        <span>📌 赤いピンからドラッグ（または2枚クリック）で赤い糸を繋ぐ</span>
        <span>📄 カード本体をドラッグでボード上を自由移動 ／ [N] 付箋メモ追加</span>
        <span>⌨️ [1-6] 容疑者絞込 ／ [A] 告発 ／ [R] 整列</span>
      </div>
    </div>
  </div>`;
}

function suspectChipHtml(s: Suspect, idx: number): string {
  const badge = suspectBadge(s);
  const active = filterSuspectId === s.id;
  return `<button class="suspect-chip ${active ? 'active' : ''} ${badge.cls}" data-act="filter" data-id="${s.id}" title="クリックで関連証拠をハイライト (キー: ${idx + 1})">
    <div class="polaroid">${suspectSvg(s.color, s.styleIdx)}</div>
    <div class="s-info">
      <div class="s-name">${s.name}</div>
      <div class="s-role">${s.role}</div>
      <div class="s-badge ${badge.cls}">${badge.text}</div>
    </div>
  </button>`;
}

function cardHtml(card: EvidenceCard): string {
  const kindLabel = {
    testimony: '証言',
    evidence: '客観証拠',
    confession: '弁明',
    forged: '提出証拠',
  }[card.kind];
  const isSelected = selectedCardId === card.id;
  const isShaking = shakingIds.has(card.id);
  const isNew = newlyUnlockedIds.has(card.id);
  const isDimmed =
    filterSuspectId !== null && !card.suspectIds.includes(filterSuspectId);
  const isHint = getCase()?.highlightedHintCardId === card.id;

  return `<article class="ev-card ${card.kind} ${isSelected ? 'selected' : ''} ${card.solved ? 'solved' : ''} ${isShaking ? 'shake' : ''} ${isNew ? 'pop-in' : ''} ${isDimmed ? 'dimmed' : ''} ${isHint ? 'hint-glow' : ''}"
    data-card="${card.id}"
    style="left:${card.x}%;top:${card.y}%;transform:translate(-50%,-50%) rotate(${card.rot}deg);">
    <div class="thumbtack" data-pin="${card.id}" title="ドラッグして別のカードへ赤い糸を引く"></div>
    <div class="card-head">
      <span class="kind-tag ${card.kind}">${kindLabel}</span>
      ${card.timestamp ? `<span class="ts">${card.timestamp}</span>` : ''}
    </div>
    <h3 class="card-title">${card.title}</h3>
    <p class="card-body">${card.body}</p>
    ${card.solved ? `<div class="stamp">${card.isForged ? '改ざん暴く' : '矛盾立証'}</div>` : ''}
  </article>`;
}

function noteHtml(n: StickyNote): string {
  return `<div class="sticky-note" data-note="${n.id}" style="left:${n.x}%;top:${n.y}%;transform:translate(-50%,-50%) rotate(${n.rot}deg);">
    <div class="note-bar" data-note-drag="${n.id}">
      <span>📝 メモ</span>
      <button class="note-del" data-act="delnote" data-id="${n.id}" title="削除">×</button>
    </div>
    <textarea name="note-${n.id}" data-note-input="${n.id}" placeholder="推理メモを入力…">${n.text}</textarea>
  </div>`;
}

function boardHtml(): string {
  const c = getCase();
  if (!run || !c) return '';
  const unlockedCards = c.cards.filter((x) => x.unlocked);
  const solvedFatal = c.contradictions.some((ct) => ct.isFatal && ct.solved);

  return `<div class="board-layout">
    <section class="suspect-strip">
      <div class="suspects-list">
        ${c.suspects.map((s, i) => suspectChipHtml(s, i)).join('')}
      </div>
      <div class="accuse-box">
        ${
          c.turnsLeft === 0
            ? '<div class="urgent-msg">⏰ タイムアップ！現在の証拠で犯人を告発してください</div>'
            : ''
        }
        <button class="btn-accuse ${solvedFatal ? 'ready' : ''}" data-act="openaccuse">
          ⚖️ 犯人を告発する (A)
        </button>
      </div>
    </section>

    <section class="corkboard" id="corkboard">
      <div class="case-ribbon">
        <span>被害者: <b>${c.victimName}</b></span>
        <span>現場: <b>${c.crimeRoom}</b></span>
        <span>推定時刻: <b>${c.crimeTime}</b></span>
        <span>凶器: <b>${c.weapon}</b></span>
      </div>
      <svg class="thread-layer" id="threadLayer"></svg>
      ${unlockedCards.map((card) => cardHtml(card)).join('')}
      ${c.notes.map((n) => noteHtml(n)).join('')}
      ${
        lastContradiction
          ? `<div class="contradiction-banner">
              <div class="cb-badge">⚡ 矛盾を暴いた！ — ${lastContradiction.title}</div>
              <p>${lastContradiction.explanation}</p>
              <button class="btn-ghost small" data-act="closebanner">閉じる</button>
            </div>`
          : ''
      }
      <div class="board-hint">📌 ピンからドラッグ（または2枚クリック）で赤い糸 ／ 📄 カード本体ドラッグで自由移動 ／ 📝 [N] 付箋</div>
    </section>

    <footer class="perk-bar">
      <span class="perk-label">捜査ツール:</span>
      ${
        run.perks.length === 0
          ? '<span class="perk-empty">まだ所持していません（キャンペーン事件クリアで獲得）</span>'
          : run.perks
              .map((pid) => {
                const p = PERKS[pid];
                const used = Boolean(c.perkUsedThisCase[pid]);
                if (p.kind === 'active') {
                  return `<button class="perk-btn active-perk" data-act="useperk" data-perk="${pid}" ${used ? 'disabled' : ''} title="${p.desc}">
                    ${p.icon} ${p.name} ${used ? '(使用済)' : '(使用)'}
                  </button>`;
                }
                return `<span class="perk-btn passive-perk" title="${p.desc}">${p.icon} ${p.name}</span>`;
              })
              .join('')
      }
    </footer>
  </div>`;
}

function accuseModalHtml(): string {
  const c = getCase();
  if (!c) return '';
  return `<div class="modal-backdrop" data-act="closemodal">
    <div class="modal-panel" data-stop="1">
      <h2>⚖️ 誰を犯人として告発する？</h2>
      <p class="modal-sub">誤認逮捕をすると信頼度 ❤️ が1失われます。</p>
      <div class="accuse-grid">
        ${c.suspects
          .map((s) => {
            const b = suspectBadge(s);
            return `<button class="accuse-card ${s.cleared ? 'is-cleared' : ''}" data-act="accuse" data-id="${s.id}">
              <div class="polaroid lg">${suspectSvg(s.color, s.styleIdx)}</div>
              <div class="ac-name">${s.name}</div>
              <div class="ac-role">${s.role}</div>
              <div class="s-badge ${b.cls}">${b.text}</div>
            </button>`;
          })
          .join('')}
      </div>
      <button class="btn-secondary" data-act="closemodal">捜査に戻る (Esc)</button>
    </div>
  </div>`;
}

function briefModalHtml(): string {
  const c = getCase();
  if (!c) return '';
  return `<div class="modal-backdrop" data-act="closemodal">
    <div class="modal-panel" data-stop="1">
      <h2>📄 ${c.isDaily ? `本日の特別事件 (${c.dailyDate})` : `CASE ${c.caseNum}`}：${c.settingTitle}</h2>
      <p class="brief-desc">${c.settingDesc}</p>
      <div class="brief-facts">
        <div><span>被害者</span><b>${c.victimName}</b></div>
        <div><span>犯行現場</span><b>${c.crimeRoom}</b></div>
        <div><span>推定時刻</span><b>${c.crimeTime}</b></div>
        <div><span>推定凶器</span><b>${c.weapon}</b></div>
      </div>
      <p class="modal-sub">ヒント：犯人のアリバイ嘘や偽造証拠、共犯者の偽証を赤い糸で暴いてください。</p>
      <button class="btn-primary" data-act="closemodal">ボードへ戻る</button>
    </div>
  </div>`;
}

function logModalHtml(): string {
  const c = getCase();
  if (!c) return '';
  const solved = c.contradictions.filter((ct) => ct.solved);
  return `<div class="modal-backdrop" data-act="closemodal">
    <div class="modal-panel" data-stop="1">
      <h2>📜 解明ログ (${solved.length}/${c.contradictions.length})</h2>
      ${
        solved.length === 0
          ? '<p class="modal-sub">まだ暴かれた矛盾はありません。</p>'
          : `<div class="truth-reveal"><ul>${solved
              .map((ct) => `<li><b>${ct.title}</b>：${ct.explanation}</li>`)
              .join('')}</ul></div>`
      }
      <button class="btn-primary" data-act="closemodal">閉じる</button>
    </div>
  </div>`;
}

function achModalHtml(): string {
  const list = Object.values(ACHIEVEMENTS);
  return `<div class="modal-backdrop" data-act="closemodal">
    <div class="modal-panel wide" data-stop="1">
      <h2>🏆 実績一覧 (${meta.achievements.length}/${list.length})</h2>
      <div class="ach-grid">
        ${list
          .map((a) => {
            const ok = meta.achievements.includes(a.id);
            return `<div class="ach-item ${ok ? 'unlocked' : 'locked'}">
              <div class="ach-item-ic">${ok ? a.icon : '🔒'}</div>
              <div><b>${a.title}</b><small>${a.desc}</small></div>
            </div>`;
          })
          .join('')}
      </div>
      <button class="btn-primary" data-act="closemodal">閉じる</button>
    </div>
  </div>`;
}

function caseClearHtml(): string {
  if (!lastClearedInfo) return '';
  const { caseNum, culprit, scoreGained, perfect, turnsBonus } = lastClearedInfo;
  return `<div class="center-panel">
    <div class="stamp-big">CASE SOLVED</div>
    <h2>事件 ${caseNum} 解決！</h2>
    <p>真犯人 <b>${culprit.name}（${culprit.role}）</b> の嘘を完全に暴き、逮捕した。</p>
    <div class="score-breakdown">
      <div>獲得スコア: <b>+${scoreGained}</b></div>
      <div>残りターンボーナス: <b>+${turnsBonus}</b></div>
      ${perfect ? '<div class="perfect-tag">✨ パーフェクト推理達成！</div>' : ''}
    </div>
    <button class="btn-primary big" data-act="todraft">次の事件へ — 捜査ツールを選択 ▶</button>
  </div>`;
}

function perkDraftHtml(): string {
  return `<div class="center-panel wide">
    <h2>🧰 新たな捜査ツールを1つ選択</h2>
    <p class="modal-sub">次の事件から使える特殊スキル／ガジェットを1つ獲得します。</p>
    <div class="draft-grid">
      ${draftOptions
        .map((pid) => {
          const p = PERKS[pid];
          return `<button class="draft-card" data-act="pickperk" data-perk="${pid}">
            <div class="draft-icon">${p.icon}</div>
            <div class="draft-kind">${p.kind === 'active' ? 'アクティブ' : 'パッシブ'}</div>
            <h3>${p.name}</h3>
            <p>${p.desc}</p>
          </button>`;
        })
        .join('')}
    </div>
  </div>`;
}

function runEndHtml(): string {
  if (!run) return '';
  const isDaily = run.mode === 'daily';
  const won = run.credibility > 0 && (isDaily ? run.solvedCases >= 1 : run.solvedCases >= TOTAL_CASES);
  const c = run.currentCase;
  const trueCulprit = c?.suspects.find((s) => s.isCulprit);

  return `<div class="center-panel ${won ? 'win-panel' : 'lose-panel'}">
    <div class="pin-hero">${won ? '🏆' : '📁'}</div>
    <h2>${won ? (isDaily ? '本日の特別事件・解決！' : '全5事件・完全解決！') : '捜査打ち切り…'}</h2>
    <p>${won ? '見事、張り巡らされた嘘の糸をすべて断ち切った！' : '信頼を失い、事件は迷宮入りとなった。'}</p>
    ${
      !won && trueCulprit && c
        ? `<div class="truth-reveal">
            <h3>真実の記録 (${isDaily ? 'DAILY' : `CASE ${c.caseNum}`})</h3>
            <p>真犯人：<b>${trueCulprit.name}（${trueCulprit.role}）</b></p>
            <ul>${c.contradictions.map((ct) => `<li><b>${ct.title}</b>：${ct.explanation}</li>`).join('')}</ul>
          </div>`
        : ''
    }
    <div class="score-breakdown">
      <div>最終スコア: <b>${run.score}</b></div>
      <div>解決事件数: <b>${run.solvedCases}/${isDaily ? 1 : TOTAL_CASES}</b></div>
      <div>シード: <b>#${run.seed}</b></div>
    </div>
    <div class="title-actions">
      ${won && isDaily ? '<button class="btn-daily big" data-act="share">📋 結果をシェアコピー</button>' : ''}
      <button class="btn-primary big" data-act="retryseed">同じシードで再挑戦</button>
      <button class="btn-secondary big" data-act="totitle">タイトルへ戻る</button>
    </div>
  </div>`;
}

// ---- SVG Thread Drawing ----

function getPinCenter(cardId: string): { x: number; y: number } | null {
  const board = document.getElementById('corkboard');
  const pin = document.querySelector<HTMLElement>(`[data-pin="${cardId}"]`);
  if (!board || !pin) return null;
  const br = board.getBoundingClientRect();
  const pr = pin.getBoundingClientRect();
  return {
    x: pr.left - br.left + pr.width / 2,
    y: pr.top - br.top + pr.height / 2,
  };
}

function drawThreads(): void {
  const svg = document.getElementById('threadLayer');
  const c = getCase();
  if (!svg || !c) return;

  const lines: string[] = [];
  for (const ct of c.contradictions) {
    if (!ct.solved) continue;
    const p1 = getPinCenter(ct.cardA);
    const p2 = getPinCenter(ct.cardB);
    if (!p1 || !p2) continue;
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2 + 14;
    lines.push(
      `<path d="M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}" class="red-thread solved-thread" />`,
    );
    lines.push(
      `<circle cx="${mx}" cy="${my - 4}" r="11" class="thread-knot" />`,
      `<text x="${mx}" y="${my}" class="thread-label">!</text>`,
    );
  }

  if (dragMode === 'thread' && dragTargetId && dragMoved) {
    const p1 = getPinCenter(dragTargetId);
    if (p1) {
      lines.push(
        `<line x1="${p1.x}" y1="${p1.y}" x2="${dragPointer.x}" y2="${dragPointer.y}" class="red-thread live-thread" />`,
      );
    }
  } else if (selectedCardId) {
    const p1 = getPinCenter(selectedCardId);
    if (p1) {
      lines.push(`<circle cx="${p1.x}" cy="${p1.y}" r="13" class="pin-halo" />`);
    }
  }

  svg.innerHTML = lines.join('');
}

// ---- Main Render ----

function render(): void {
  let content = '';
  switch (screen) {
    case 'title':
      content = titleHtml();
      break;
    case 'board':
      content = boardHtml();
      break;
    case 'caseClear':
      content = caseClearHtml();
      break;
    case 'perkDraft':
      content = perkDraftHtml();
      break;
    case 'runEnd':
      content = runEndHtml();
      break;
  }

  app.innerHTML = `${screen === 'title' ? '' : topBarHtml()}<main>${content}</main>${
    showAccuseModal ? accuseModalHtml() : ''
  }${showBriefModal ? briefModalHtml() : ''}${showLogModal ? logModalHtml() : ''}${
    showAchModal ? achModalHtml() : ''
  }`;

  if (screen === 'board') {
    requestAnimationFrame(drawThreads);
  }
}

// ---- Event Listeners ----

app.addEventListener('input', (ev) => {
  const target = ev.target as HTMLElement;
  if (target.id === 'seedInput') {
    seedInput = (target as HTMLInputElement).value;
    return;
  }
  const noteId = target.dataset.noteInput;
  if (noteId) {
    const c = getCase();
    const note = c?.notes.find((n) => n.id === noteId);
    if (note) {
      note.text = (target as HTMLTextAreaElement).value;
      saveRun();
    }
  }
});

app.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement;
  const actEl = target.closest<HTMLElement>('[data-act]');
  if (actEl) {
    const act = actEl.dataset.act;
    switch (act) {
      case 'newrun':
        startNewRun(seedInput, false);
        return;
      case 'daily':
        startNewRun('', true);
        return;
      case 'resume': {
        const saved = loadRun();
        if (saved && saved.currentCase) {
          run = saved;
          resetCaseUiState();
          screen = 'board';
          render();
        }
        return;
      }
      case 'home':
        screen = 'title';
        render();
        return;
      case 'totitle':
        run = null;
        screen = 'title';
        render();
        return;
      case 'retryseed':
        if (run) startNewRun(String(run.seed), run.mode === 'daily');
        return;
      case 'share': {
        const txt = buildDailyShareText();
        void navigator.clipboard?.writeText(txt);
        showToast('結果をクリップボードにコピーしました！', 'good');
        return;
      }
      case 'mute':
        toggleMute();
        render();
        return;
      case 'copyseed':
        if (run) {
          void navigator.clipboard?.writeText(String(run.seed));
          showToast(`シード #${run.seed} をコピーしました`, 'good');
        }
        return;
      case 'addnote':
        addStickyNote();
        return;
      case 'delnote': {
        const c = getCase();
        const nid = actEl.dataset.id;
        if (c && nid) {
          c.notes = c.notes.filter((n) => n.id !== nid);
          saveRun();
          render();
        }
        return;
      }
      case 'brief':
        showBriefModal = true;
        render();
        return;
      case 'log':
        showLogModal = true;
        render();
        return;
      case 'openach':
        showAchModal = true;
        render();
        return;
      case 'align': {
        const c = getCase();
        if (c) {
          layoutBoardCards(c.cards);
          sfx.pin();
          saveRun();
          render();
        }
        return;
      }
      case 'filter': {
        const sid = actEl.dataset.id ?? null;
        filterSuspectId = filterSuspectId === sid ? null : sid;
        render();
        return;
      }
      case 'openaccuse':
        showAccuseModal = true;
        render();
        return;
      case 'closemodal':
        if (target.closest('[data-stop]') && !actEl.matches('button')) return;
        showAccuseModal = false;
        showBriefModal = false;
        showLogModal = false;
        showAchModal = false;
        render();
        return;
      case 'accuse':
        if (actEl.dataset.id) accuseSuspect(actEl.dataset.id);
        return;
      case 'closebanner':
        lastContradiction = null;
        render();
        return;
      case 'useperk':
        if (actEl.dataset.perk) useActivePerk(actEl.dataset.perk as PerkId);
        return;
      case 'todraft':
        openPerkDraft();
        return;
      case 'pickperk':
        if (actEl.dataset.perk) pickPerk(actEl.dataset.perk as PerkId);
        return;
    }
  }

  if (
    screen === 'board' &&
    !target.closest('.ev-card') &&
    !target.closest('.sticky-note') &&
    selectedCardId
  ) {
    selectedCardId = null;
    render();
  }
});

// Dual-drag: Pin -> Red Thread | Card Body -> Free Move (or Click-to-Link) | Note Bar -> Move Note
app.addEventListener('pointerdown', (ev) => {
  if (screen !== 'board' || showAccuseModal || showBriefModal || showLogModal) return;
  const target = ev.target as HTMLElement;
  const board = document.getElementById('corkboard');
  const c = getCase();
  if (!board || !c) return;

  const pinEl = target.closest<HTMLElement>('[data-pin]');
  if (pinEl) {
    dragMode = 'thread';
    dragTargetId = pinEl.dataset.pin ?? null;
    dragMoved = false;
    dragStartPt = { x: ev.clientX, y: ev.clientY };
    const br = board.getBoundingClientRect();
    dragPointer = { x: ev.clientX - br.left, y: ev.clientY - br.top };
    return;
  }

  const noteDrag = target.closest<HTMLElement>('[data-note-drag]');
  if (noteDrag && !target.closest('[data-act="delnote"]')) {
    const nid = noteDrag.dataset.noteDrag ?? null;
    const note = c.notes.find((n) => n.id === nid);
    if (note) {
      dragMode = 'moveNote';
      dragTargetId = nid;
      dragMoved = false;
      dragStartPt = { x: ev.clientX, y: ev.clientY };
      dragOrigPct = { x: note.x, y: note.y };
    }
    return;
  }

  const cardEl = target.closest<HTMLElement>('[data-card]');
  if (cardEl) {
    const cid = cardEl.dataset.card ?? null;
    const card = c.cards.find((x) => x.id === cid);
    if (card) {
      dragMode = 'moveCard';
      dragTargetId = cid;
      dragMoved = false;
      dragStartPt = { x: ev.clientX, y: ev.clientY };
      dragOrigPct = { x: card.x, y: card.y };
    }
  }
});

window.addEventListener('pointermove', (ev) => {
  if (dragMode === 'none' || !dragTargetId || screen !== 'board') return;
  const board = document.getElementById('corkboard');
  const c = getCase();
  if (!board || !c) return;

  const dx = ev.clientX - dragStartPt.x;
  const dy = ev.clientY - dragStartPt.y;
  if (Math.hypot(dx, dy) > 8) {
    if (!dragMoved && dragMode === 'thread') sfx.stretch();
    dragMoved = true;
  }

  const br = board.getBoundingClientRect();
  if (dragMode === 'thread') {
    dragPointer = { x: ev.clientX - br.left, y: ev.clientY - br.top };
    if (dragMoved) drawThreads();
  } else if (dragMode === 'moveCard' && dragMoved) {
    const card = c.cards.find((x) => x.id === dragTargetId);
    const el = document.querySelector<HTMLElement>(`[data-card="${dragTargetId}"]`);
    if (card && el) {
      card.x = Number(Math.max(7, Math.min(93, dragOrigPct.x + (dx / br.width) * 100)).toFixed(2));
      card.y = Number(Math.max(10, Math.min(90, dragOrigPct.y + (dy / br.height) * 100)).toFixed(2));
      el.style.left = `${card.x}%`;
      el.style.top = `${card.y}%`;
      drawThreads();
    }
  } else if (dragMode === 'moveNote' && dragMoved) {
    const note = c.notes.find((n) => n.id === dragTargetId);
    const el = document.querySelector<HTMLElement>(`[data-note="${dragTargetId}"]`);
    if (note && el) {
      note.x = Number(Math.max(7, Math.min(93, dragOrigPct.x + (dx / br.width) * 100)).toFixed(2));
      note.y = Number(Math.max(10, Math.min(90, dragOrigPct.y + (dy / br.height) * 100)).toFixed(2));
      el.style.left = `${note.x}%`;
      el.style.top = `${note.y}%`;
    }
  }
});

window.addEventListener('pointerup', (ev) => {
  if (dragMode === 'none') return;
  const mode = dragMode;
  const fromId = dragTargetId;
  const wasDrag = dragMoved;
  dragMode = 'none';
  dragTargetId = null;
  dragMoved = false;

  if (screen !== 'board' || !fromId) return;

  if (mode === 'moveCard' && wasDrag) {
    saveRun();
    drawThreads();
    return;
  }
  if (mode === 'moveNote' && wasDrag) {
    saveRun();
    return;
  }

  const hitEl = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
  const targetCard = hitEl?.closest<HTMLElement>('[data-card]');
  const toId = targetCard?.dataset.card ?? null;

  if (mode === 'thread' && wasDrag) {
    if (toId && toId !== fromId) {
      attemptLink(fromId, toId);
    } else {
      drawThreads();
    }
    return;
  }

  // Click fallback for both pin and card body (Click A -> Click B)
  if (toId === fromId) {
    if (selectedCardId === null) {
      selectedCardId = fromId;
      sfx.pin();
      render();
    } else if (selectedCardId === fromId) {
      selectedCardId = null;
      render();
    } else {
      attemptLink(selectedCardId, fromId);
    }
  }
});

window.addEventListener('resize', () => {
  if (screen === 'board') drawThreads();
});

window.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
  if (ev.key === 'm' || ev.key === 'M') {
    toggleMute();
    render();
    return;
  }
  if (ev.key === 'Escape') {
    if (showAccuseModal || showBriefModal || showLogModal || showAchModal) {
      showAccuseModal = false;
      showBriefModal = false;
      showLogModal = false;
      showAchModal = false;
      render();
      return;
    }
  }
  if (screen !== 'board') return;
  if (ev.key === 'Escape') {
    if (selectedCardId) {
      selectedCardId = null;
      render();
    } else if (filterSuspectId) {
      filterSuspectId = null;
      render();
    }
  } else if (ev.key === 'a' || ev.key === 'A') {
    showAccuseModal = !showAccuseModal;
    render();
  } else if (ev.key === 'n' || ev.key === 'N') {
    addStickyNote();
  } else if (ev.key === 'r' || ev.key === 'R') {
    const c = getCase();
    if (c) {
      layoutBoardCards(c.cards);
      sfx.pin();
      saveRun();
      render();
    }
  } else if (/^[1-6]$/.test(ev.key)) {
    const c = getCase();
    const idx = Number(ev.key) - 1;
    if (c && c.suspects[idx]) {
      const sid = c.suspects[idx].id;
      filterSuspectId = filterSuspectId === sid ? null : sid;
      render();
    }
  }
});

render();
