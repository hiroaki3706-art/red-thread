import { ACHIEVEMENTS } from '../data';
import { state } from '../state';
import type { Modal } from '../state';
import type { CaseData } from '../types';
import { portrait, suspectBadge } from './common';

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
    `<h2>⚖️ 誰を犯人として告発する？</h2>
    <p class="modal-sub">間違えると信頼度 ❤️ が1減ります。</p>
    <div class="accuse-grid">${cards}</div>
    <button class="btn-secondary" data-act="closemodal">捜査に戻る (Esc)</button>`,
    true,
  );
}

function briefModal(c: CaseData): string {
  return frame(`<h2>📄 ${c.isDaily ? `本日の特別事件 (${c.dailyDate})` : `事件 ${c.caseNum}`}：${c.settingTitle}</h2>
    <p class="brief-desc">${c.settingDesc}</p>
    <div class="brief-facts">
      <div><span>被害者</span><b>${c.victimName}</b></div>
      <div><span>犯行現場</span><b>${c.crimeRoom}</b></div>
      <div><span>推定時刻</span><b>${c.crimeTime}</b></div>
      <div><span>推定凶器</span><b>${c.weapon}</b></div>
    </div>
    <p class="modal-sub">ヒント：犯人の嘘や偽造証拠を、それを否定する記録と赤い糸で結びます。</p>
    <button class="btn-primary" data-act="closemodal">ボードへ戻る</button>`);
}

function logModal(c: CaseData): string {
  const solved = c.contradictions.filter((p) => p.solved);
  return frame(`<h2>📜 解明ログ (${solved.length}/${c.contradictions.length})</h2>
    ${
      solved.length === 0
        ? '<p class="modal-sub">まだ矛盾を暴いていません。ボードで食い違う2枚を赤い糸で結んでみましょう。</p>'
        : `<div class="truth-reveal"><ul>${solved.map((p) => `<li><b>${p.title}</b>：${p.explanation}</li>`).join('')}</ul></div>`
    }
    <button class="btn-primary" data-act="closemodal">ボードへ戻る</button>`);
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
    `<h2>🏆 実績一覧 (${state.meta.achievements.length}/${list.length})</h2>
    <div class="ach-grid">${items}</div>
    <button class="btn-primary" data-act="closemodal">閉じる</button>`,
    true,
  );
}

function helpModal(): string {
  return frame(`<h2>❓ 遊び方</h2>
    <ol class="help-list">
      <li><b>食い違う2枚を結ぶ</b><br>赤いピンからドラッグ、または2枚を順にクリックします。</li>
      <li><b>嘘を崩すと新しい証拠が出る</b><br>関係ない2枚を結ぶと、残りターンが1減ります。</li>
      <li><b>犯人を告発する</b><br>確信できたら告発します。間違えると信頼度が減ります。</li>
    </ol>
    <p class="modal-sub">キー操作：[1〜6] 容疑者で絞り込み ／ [A] 告発 ／ [N] 付箋 ／ [R] 整列 ／ [M] 音 ／ [Esc] 閉じる</p>
    <button class="btn-primary" data-act="closemodal">わかった</button>`);
}

function confirmModal(act: 'confirmnewrun' | 'confirmdaily'): string {
  return frame(`<h2>途中の捜査を破棄しますか？</h2>
    <p class="modal-sub">保存されている捜査は消えて、元に戻せません。</p>
    <div class="title-actions">
      <button class="btn-primary" data-act="${act}">破棄して始める</button>
      <button class="btn-secondary" data-act="closemodal">やめる</button>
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
    case 'help':
      return helpModal();
    case 'confirmNew':
      return confirmModal('confirmnewrun');
    case 'confirmDaily':
      return confirmModal('confirmdaily');
  }
}
