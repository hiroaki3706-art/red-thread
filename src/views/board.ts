import { isMuted } from '../audio';
import { boardRows } from '../caseGen';
import { TOTAL_CASES } from '../constants';
import { PERKS } from '../data';
import { state } from '../state';
import type { CardKind, CaseData, EvidenceCard, PerkId, RunState, StickyNote, Suspect } from '../types';
import { escapeHtml } from '../ui/html';
import { portrait, suspectBadge } from './common';

const ROW_HEIGHT_PX = 240;

const KIND_LABEL: Record<CardKind, string> = {
  testimony: '証言',
  evidence: '客観証拠',
  confession: '弁明',
  forged: '提出証拠',
};

export function topBarHtml(run: RunState): string {
  const c = run.currentCase;
  const hearts = '❤️'.repeat(run.credibility) + '🖤'.repeat(run.maxCredibility - run.credibility);
  const label = c.isDaily
    ? `📅 本日の特別事件 · ${c.settingTitle}`
    : `事件 ${c.caseNum}/${TOTAL_CASES} · ${c.settingTitle}`;
  const boardTools =
    state.screen === 'board'
      ? `<button class="btn-ghost" data-act="addnote" title="付箋メモを追加 (N)">📝 付箋</button>
         <button class="btn-ghost" data-act="log">📜 解明ログ</button>
         <button class="btn-ghost" data-act="brief">📄 事件概要</button>
         <button class="btn-ghost" data-act="align" title="カードを整列 (R)">📐 整列</button>`
      : '';

  return `<header class="topbar">
    <div class="brand-mini">🔴 RED THREAD</div>
    <div class="case-badge">${label}</div>
    <div class="stat-pill" title="信頼度（誤認逮捕で減ります）">${hearts}</div>
    <div class="stat-pill ${c.turnsLeft <= 1 ? 'danger' : ''}" title="残り調査ターン">⏱️ 残り <b>${c.turnsLeft}</b></div>
    <div class="stat-pill" title="スコア">🏆 ${run.score}</div>
    <button class="btn-ghost" data-act="copyseed" title="事件番号をコピー">事件番号 ${run.seed} 📋</button>
    <div class="spacer"></div>
    ${boardTools}
    <button class="btn-ghost" data-act="help" title="遊び方">❓</button>
    <button class="btn-ghost" data-act="mute" title="音のオン・オフ (M)">${isMuted() ? '🔇' : '🔊'}</button>
    <button class="btn-ghost" data-act="home" title="タイトルへ">🏠</button>
  </header>`;
}

function suspectChipHtml(s: Suspect, idx: number): string {
  const badge = suspectBadge(s);
  const active = state.filterSuspectId === s.id;
  return `<button class="suspect-chip ${active ? 'active' : ''} ${badge.cls}" data-act="filter" data-id="${s.id}" aria-pressed="${active}" title="関連する証拠だけを目立たせる（キー: ${idx + 1}）">
    ${portrait(s)}
    <div class="s-info">
      <div class="s-name">${s.name}</div>
      <div class="s-role">${s.role}</div>
      <div class="s-badge ${badge.cls}">${badge.text}</div>
    </div>
  </button>`;
}

function cardHtml(card: EvidenceCard, c: CaseData): string {
  const classes = [
    'ev-card',
    card.kind,
    state.selectedCardId === card.id && 'selected',
    card.solved && 'solved',
    state.shakingIds.has(card.id) && 'shake',
    state.newlyUnlockedIds.has(card.id) && 'pop-in',
    state.filterSuspectId !== null && !card.suspectIds.includes(state.filterSuspectId) && 'dimmed',
    c.highlightedHintCardId === card.id && 'hint-glow',
  ]
    .filter(Boolean)
    .join(' ');

  return `<article class="${classes}" data-card="${card.id}" tabindex="0"
    style="left:${card.x}%;top:${card.y}%;transform:translate(-50%,-50%) rotate(${card.rot}deg);">
    <div class="thumbtack" data-pin="${card.id}" title="ドラッグして別のカードへ赤い糸を引く"></div>
    <div class="card-head">
      <span class="kind-tag ${card.kind}">${KIND_LABEL[card.kind]}</span>
      ${card.timestamp ? `<span class="ts">${card.timestamp}</span>` : ''}
    </div>
    <h3 class="card-title">${card.title}</h3>
    <p class="card-body">${card.body}</p>
    ${card.solved ? `<div class="stamp">${card.isForged ? '偽造を看破' : '矛盾立証'}</div>` : ''}
  </article>`;
}

function noteHtml(n: StickyNote): string {
  return `<div class="sticky-note" data-note="${n.id}" style="left:${n.x}%;top:${n.y}%;transform:translate(-50%,-50%) rotate(${n.rot}deg);">
    <div class="note-bar" data-note-drag="${n.id}">
      <span>📝 メモ</span>
      <button class="note-del" data-act="delnote" data-id="${n.id}" title="削除">×</button>
    </div>
    <textarea name="note-${n.id}" data-note-input="${n.id}" placeholder="推理メモを入力…">${escapeHtml(n.text)}</textarea>
  </div>`;
}

function perkHtml(id: PerkId, c: CaseData): string {
  const p = PERKS[id];
  if (p.kind === 'passive') {
    return `<span class="perk-btn passive-perk" title="${p.desc}">${p.icon} ${p.name}</span>`;
  }
  const used = Boolean(c.perkUsedThisCase[id]);
  return `<button class="perk-btn active-perk" data-act="useperk" data-perk="${id}" ${used ? 'disabled' : ''} title="${p.desc}">
    ${p.icon} ${p.name} ${used ? '（使用済）' : '（使う）'}
  </button>`;
}

export function boardHtml(run: RunState): string {
  const c = run.currentCase;
  const unlocked = c.cards.filter((x) => x.unlocked);
  const solvedFatal = c.contradictions.some((p) => p.isFatal && p.solved);
  const last = state.lastContradiction;

  return `<div class="board-layout">
    <section class="suspect-strip">
      <div class="suspects-list">${c.suspects.map(suspectChipHtml).join('')}</div>
      <div class="accuse-box">
        ${c.turnsLeft === 0 ? '<div class="urgent-msg">⏰ 調査時間切れ。今ある証拠で犯人を告発してください</div>' : ''}
        <button class="btn-accuse ${solvedFatal ? 'ready' : ''}" data-act="openaccuse">⚖️ 犯人を告発する (A)</button>
      </div>
    </section>

    <div class="case-ribbon">
      <span>被害者 <b>${c.victimName}</b></span>
      <span>現場 <b>${c.crimeRoom}</b></span>
      <span>推定時刻 <b>${c.crimeTime}</b></span>
      <span>凶器 <b>${c.weapon}</b></span>
    </div>

    <div class="board-wrap">
      <section class="corkboard" id="corkboard">
        <div class="board-canvas" id="boardCanvas" style="min-height:${boardRows(unlocked.length) * ROW_HEIGHT_PX}px">
          <svg class="thread-layer" id="threadLayer"></svg>
          ${unlocked.map((card) => cardHtml(card, c)).join('')}
          ${c.notes.map(noteHtml).join('')}
        </div>
      </section>
      ${
        last
          ? `<div class="contradiction-banner" role="status">
              <div class="cb-badge">⚡ 矛盾を暴いた！ — ${last.title}</div>
              <p>${last.explanation}</p>
              <button class="btn-ghost small" data-act="closebanner">閉じる</button>
            </div>`
          : ''
      }
    </div>

    <footer class="perk-bar">
      <span class="perk-label">捜査ツール</span>
      ${
        run.perks.length === 0
          ? '<span class="perk-empty">まだありません（事件を解決すると選べます）</span>'
          : run.perks.map((id) => perkHtml(id, c)).join('')
      }
    </footer>
  </div>`;
}
