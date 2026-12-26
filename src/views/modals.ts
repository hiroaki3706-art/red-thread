import { ACHIEVEMENTS } from '../data';
import { t } from '../i18n';
import { pastDates } from '../logic/streak';
import { state } from '../state';
import type { Modal } from '../state';
import type { CaseData } from '../types';
import { portrait, suspectBadge } from './common';
import { cluesHtml } from './mastermind';

function frame(body: string, wide = false): string {
  return `<div class="modal-backdrop" data-act="closemodal">
    <div class="modal-panel ${wide ? 'wide' : ''}" data-stop="1" role="dialog" aria-modal="true">${body}</div>
  </div>`;
}

function accuseModal(c: CaseData): string {
  const cards = c.suspects
    .map((s) => {
      const b = suspectBadge(s);
      return `<button class="accuse-card ${s.cleared ? 'is-cleared' : ''}" data-act="accuse" data-id="${s.id}" ${s.cleared ? 'disabled' : ''}>
        ${portrait(s, true)}
        <div class="ac-name">${s.name}</div>
        <div class="ac-role">${s.role}</div>
        <div class="s-badge ${b.cls}">${b.text}</div>
      </button>`;
    })
    .join('');
  return frame(
    `<h2>⚖️ ${t('誰を犯人として告発する？', 'Who do you accuse?')}</h2>
    <p class="modal-sub">${t('間違えると信頼度 ❤️ が1減ります。', 'A wrong accusation costs 1 trust ❤️.')}</p>
    <div class="accuse-grid">${cards}</div>
    <button class="btn-secondary" data-act="closemodal">${t('捜査に戻る (Esc)', 'Back (Esc)')}</button>`,
    true,
  );
}

function briefModal(c: CaseData): string {
  return frame(`<h2>📄 ${c.isDaily ? t(`特別事件 (${c.dailyDate})`, `Daily (${c.dailyDate})`) : t(`事件 ${c.caseNum}`, `Case ${c.caseNum}`)}: ${c.settingTitle}</h2>
    <p class="brief-desc">${c.settingDesc}</p>
    <div class="brief-facts">
      <div><span>${t('被害者', 'Victim')}</span><b>${c.victimName}</b></div>
      <div><span>${t('犯行現場', 'Crime scene')}</span><b>${c.crimeRoom}</b></div>
      <div><span>${t('推定時刻', 'Time')}</span><b>${c.crimeTime}</b></div>
      <div><span>${t('推定凶器', 'Weapon')}</span><b>${c.weapon}</b></div>
    </div>
    <p class="modal-sub">${t('ヒント：犯人の嘘や偽造証拠を、それを否定する記録と赤い糸で結びます。', 'Hint: tie each lie or forgery to the record that disproves it.')}</p>
    <button class="btn-primary" data-act="closemodal">${t('ボードへ戻る', 'Back to board')}</button>`);
}

function logModal(c: CaseData): string {
  const solved = c.contradictions.filter((p) => p.solved);
  return frame(`<h2>📜 ${t('解明ログ', 'Findings')} (${solved.length}/${c.contradictions.length})</h2>
    ${
      solved.length === 0
        ? `<p class="modal-sub">${t('まだ矛盾を暴いていません。ボードで食い違う2枚を赤い糸で結んでみましょう。', 'Nothing yet. Tie two conflicting cards together on the board.')}</p>`
        : `<div class="truth-reveal"><ul>${solved.map((p) => `<li><b>${p.title}</b>: ${p.explanation}</li>`).join('')}</ul></div>`
    }
    ${state.run ? cluesHtml(state.run) : ''}
    <button class="btn-primary" data-act="closemodal">${t('ボードへ戻る', 'Back to board')}</button>`);
}

function achievementsModal(): string {
  const list = Object.values(ACHIEVEMENTS);
  const items = list
    .map((a) => {
      const ok = state.meta.achievements.includes(a.id);
      return `<div class="ach-item ${ok ? 'unlocked' : 'locked'}">
        <div class="ach-item-ic">${ok ? a.icon : '🔒'}</div>
        <div><b>${a.title}</b><small>${a.desc}</small></div>
      </div>`;
    })
    .join('');
  return frame(
    `<h2>🏆 ${t('実績一覧', 'Achievements')} (${state.meta.achievements.length}/${list.length})</h2>
    <div class="ach-grid">${items}</div>
    <button class="btn-primary" data-act="closemodal">${t('閉じる', 'Close')}</button>`,
    true,
  );
}

function archiveModal(): string {
  const items = pastDates()
    .map((date) => {
      const done = state.meta.dailyClearedDates.includes(date);
      return `<button class="archive-item ${done ? 'done' : ''}" data-act="playdate" data-date="${date}">
        <b>${date}</b><span>${done ? t('✅ 解決済', '✅ Solved') : t('未解決', 'Unsolved')}</span>
      </button>`;
    })
    .join('');
  return frame(`<h2>🗂️ ${t('過去の特別事件', 'Past cases')}</h2>
    <p class="modal-sub">${t('この7日間の事件に挑戦できます。解き逃した日を埋めると、連続記録もつながります。', 'Play any case from the past 7 days. Filling a missed day also repairs your streak.')}</p>
    <div class="archive-list">${items}</div>
    <button class="btn-secondary" data-act="closemodal">${t('閉じる', 'Close')}</button>`);
}

function helpModal(): string {
  return frame(`<h2>❓ ${t('遊び方', 'How to play')}</h2>
    <ol class="help-list">
      <li><b>${t('食い違う2枚を結ぶ', 'Tie two conflicting cards')}</b><br>${t('赤いピンからドラッグ、または2枚を順にクリックします。', 'Drag from a red pin, or click two cards in turn.')}</li>
      <li><b>${t('怪しいだけのカードに注意', 'Beware of suspicious noise')}</b><br>${t('疑わしく見えても、両立するなら矛盾ではありません。', 'A card can look damning and still contradict nothing.')}</li>
      <li><b>${t('黒幕を追う', 'Hunt the mastermind')}</b><br>${t('自白を引き出すたびに手がかりが増え、5事件の後に黒幕を推理できます。', 'Each confession yields a clue. After five cases, name the mastermind.')}</li>
      <li><b>${t('嘘を崩すと新しい証拠が出る', 'Breaking a lie reveals new evidence')}</b><br>${t('関係ない2枚を結ぶと、残りターンが1減ります。', 'Tying unrelated cards costs 1 turn.')}</li>
      <li><b>${t('犯人を告発する', 'Accuse the culprit')}</b><br>${t('決め手の矛盾まで暴いて告発し、最終対決に勝つと自白を引き出せます。間違えると信頼度が減ります。', 'Expose the fatal lie first, then win the showdown to force a confession. A wrong accusation costs trust.')}</li>
    </ol>
    <p class="modal-sub">${t('キー操作：[1〜6] 容疑者で絞り込み ／ [A] 告発 ／ [N] 付箋 ／ [R] 整列 ／ [M] 音 ／ [Esc] 閉じる', 'Keys: [1-6] filter suspect / [A] accuse / [N] note / [R] tidy / [M] sound / [Esc] close')}</p>
    <button class="btn-primary" data-act="closemodal">${t('わかった', 'Got it')}</button>`);
}

function confirmModal(act: 'confirmnewrun' | 'confirmdaily'): string {
  return frame(`<h2>${t('途中の捜査を破棄しますか？', 'Abandon the current investigation?')}</h2>
    <p class="modal-sub">${t('保存されている捜査は消えて、元に戻せません。', 'Your saved progress will be lost for good.')}</p>
    <div class="title-actions">
      <button class="btn-primary" data-act="${act}">${t('破棄して始める', 'Abandon and start')}</button>
      <button class="btn-secondary" data-act="closemodal">${t('やめる', 'Cancel')}</button>
    </div>`);
}

export function modalHtml(modal: Modal | null): string {
  const c = state.run?.currentCase;
  switch (modal) {
    case null:
      return '';
    case 'accuse':
      return c ? accuseModal(c) : '';
    case 'brief':
      return c ? briefModal(c) : '';
    case 'log':
      return c ? logModal(c) : '';
    case 'achievements':
      return achievementsModal();
    case 'archive':
      return archiveModal();
    case 'help':
      return helpModal();
    case 'confirmNew':
      return confirmModal('confirmnewrun');
    case 'confirmDaily':
      return confirmModal('confirmdaily');
  }
}
