import { isMuted } from '../audio';
import { boardRows } from '../caseGen';
import { TOTAL_CASES } from '../constants';
import { PERKS } from '../data';
import { t } from '../i18n';
import { state } from '../state';
import type { CardKind, CaseData, EvidenceCard, PerkId, RunState, StickyNote, Suspect } from '../types';
import { escapeHtml } from '../ui/html';
import { portrait, suspectBadge } from './common';

const ROW_HEIGHT_PX = 240;

const KIND_LABEL: Record<CardKind, string> = {
  testimony: t('証言', 'Statement'),
  evidence: t('客観証拠', 'Evidence'),
  confession: t('弁明', 'Excuse'),
  forged: t('提出証拠', 'Submitted'),
};

export function topBarHtml(run: RunState): string {
  const c = run.currentCase;
  const hearts = '❤️'.repeat(run.credibility) + '🖤'.repeat(run.maxCredibility - run.credibility);
  const label = c.isDaily
    ? t(`📅 特別事件 ${c.dailyDate} · ${c.settingTitle}`, `📅 Daily ${c.dailyDate} · ${c.settingTitle}`)
    : t(`事件 ${c.caseNum}/${TOTAL_CASES} · ${c.settingTitle}`, `Case ${c.caseNum}/${TOTAL_CASES} · ${c.settingTitle}`);
  const boardTools =
    state.screen === 'board'
      ? `<button class="btn-ghost" data-act="addnote" title="${t('付箋メモを追加 (N)', 'Add a sticky note (N)')}">📝 ${t('付箋', 'Note')}</button>
         <button class="btn-ghost" data-act="log">📜 ${t('解明ログ', 'Findings')}</button>
         <button class="btn-ghost" data-act="brief">📄 ${t('事件概要', 'Brief')}</button>
         <button class="btn-ghost" data-act="align" title="${t('カードを整列 (R)', 'Tidy the cards (R)')}">📐 ${t('整列', 'Tidy')}</button>`
      : '';

  return `<header class="topbar">
    <div class="brand-mini">🔴 RED THREAD</div>
    <div class="case-badge">${label}</div>
    <div class="stat-pill" title="${t('信頼度（誤認逮捕で減ります）', 'Trust (lost on wrong accusations)')}">${hearts}</div>
    <div class="stat-pill ${c.turnsLeft <= 1 ? 'danger' : ''}" title="${t('残り調査ターン', 'Turns left')}">⏱️ ${t('残り', 'Turns')} <b>${c.turnsLeft}</b></div>
    <div class="stat-pill" title="${t('スコア', 'Score')}">🏆 ${run.score}</div>
    <button class="btn-ghost" data-act="copyseed" title="${t('事件番号をコピー', 'Copy case number')}">${t('事件番号', 'No.')} ${run.seed} 📋</button>
    <div class="spacer"></div>
    ${boardTools}
    <button class="btn-ghost" data-act="help" title="${t('遊び方', 'How to play')}">❓</button>
    <button class="btn-ghost" data-act="mute" title="${t('音のオン・オフ (M)', 'Sound (M)')}">${isMuted() ? '🔇' : '🔊'}</button>
    <button class="btn-ghost" data-act="home" title="${t('タイトルへ', 'Title')}">🏠</button>
  </header>`;
}

function suspectChipHtml(s: Suspect, idx: number): string {
  const badge = suspectBadge(s);
  const active = state.filterSuspectId === s.id;
  return `<button class="suspect-chip ${active ? 'active' : ''} ${badge.cls}" data-act="filter" data-id="${s.id}" aria-pressed="${active}" title="${t(`関連する証拠だけを目立たせる（キー: ${idx + 1}）`, `Highlight related cards (key ${idx + 1})`)}">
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
    <div class="thumbtack" data-pin="${card.id}" title="${t('ドラッグして別のカードへ赤い糸を引く', 'Drag to another card to tie a thread')}"></div>
    <div class="card-head">
      <span class="kind-tag ${card.kind}">${KIND_LABEL[card.kind]}</span>
      ${card.timestamp ? `<span class="ts">${card.timestamp}</span>` : ''}
    </div>
    <h3 class="card-title">${card.title}</h3>
    <p class="card-body">${card.body}</p>
    ${card.solved ? `<div class="stamp">${card.isForged ? t('偽造を看破', 'FORGED') : t('矛盾立証', 'PROVEN')}</div>` : ''}
  </article>`;
}

function noteHtml(n: StickyNote): string {
  return `<div class="sticky-note" data-note="${n.id}" style="left:${n.x}%;top:${n.y}%;transform:translate(-50%,-50%) rotate(${n.rot}deg);">
    <div class="note-bar" data-note-drag="${n.id}">
      <span>📝 ${t('メモ', 'Note')}</span>
      <button class="note-del" data-act="delnote" data-id="${n.id}" title="${t('削除', 'Delete')}">×</button>
    </div>
    <textarea name="note-${n.id}" data-note-input="${n.id}" placeholder="${t('推理メモを入力…', 'Your theory…')}">${escapeHtml(n.text)}</textarea>
  </div>`;
}

function perkHtml(id: PerkId, c: CaseData): string {
  const p = PERKS[id];
  if (p.kind === 'passive') {
    return `<span class="perk-btn passive-perk" title="${p.desc}">${p.icon} ${p.name}</span>`;
  }
  const used = Boolean(c.perkUsedThisCase[id]);
  return `<button class="perk-btn active-perk" data-act="useperk" data-perk="${id}" ${used ? 'disabled' : ''} title="${p.desc}">
    ${p.icon} ${p.name} ${used ? t('（使用済）', '(used)') : t('（使う）', '(use)')}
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
        ${c.turnsLeft === 0 ? `<div class="urgent-msg">⏰ ${t('調査時間切れ。今ある証拠で犯人を告発してください', 'Out of turns. Make your accusation now')}</div>` : ''}
        <button class="btn-accuse ${solvedFatal ? 'ready' : ''}" data-act="openaccuse">⚖️ ${t('犯人を告発する (A)', 'Accuse (A)')}</button>
      </div>
    </section>

    <div class="case-ribbon">
      <span>${t('被害者', 'Victim')} <b>${c.victimName}</b></span>
      <span>${t('現場', 'Scene')} <b>${c.crimeRoom}</b></span>
      <span>${t('推定時刻', 'Time')} <b>${c.crimeTime}</b></span>
      <span>${t('凶器', 'Weapon')} <b>${c.weapon}</b></span>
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
              <div class="cb-badge">⚡ ${t('矛盾を暴いた！', 'Contradiction!')} — ${last.title}</div>
              <p>${last.explanation}</p>
              <button class="btn-ghost small" data-act="closebanner">${t('閉じる', 'Close')}</button>
            </div>`
          : ''
      }
    </div>

    <footer class="perk-bar">
      <span class="perk-label">${t('捜査ツール', 'Tools')}</span>
      ${
        run.perks.length === 0
          ? `<span class="perk-empty">${t('まだありません（事件を解決すると選べます）', 'None yet (solve a case to pick one)')}</span>`
          : run.perks.map((id) => perkHtml(id, c)).join('')
      }
    </footer>
  </div>`;
}
