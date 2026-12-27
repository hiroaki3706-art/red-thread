// ストーリーモードの画面。
import { CHAPTERS, type Chapter } from '../game/story';
import type { Player } from '../game/rules';
import { btn } from './panels';

export function storyHtml(p: Player): string {
  const items = CHAPTERS.map((c, i) => {
    const done = i < p.story;
    const open = i <= p.story;
    return `<li class="${done ? 'on' : ''}"><div><b>${done ? '✓ ' : ''}${open ? c.title : `第${i + 1}章(未開放)`}</b><br><small>${
      open ? `${c.kind === 'hack' ? '攻める' : '守る'} ・ ${c.goal}${done ? '' : ` ・ 報酬 ${c.reward.coins}`}` : '前の章をクリアすると読めます'}</small></div>${
      btn('chapter', i, done ? 'もう一度' : '開く', open ? (done ? '' : 'class="primary"') : 'disabled')}</li>`;
  }).join('');
  return `<p class="note">あなたは小さな会社「ヨアケ・セキュリティ」の新人です。攻める依頼は、依頼主の許可を得た侵入テストです。</p>
    <ul class="list">${items}</ul>${p.story >= CHAPTERS.length ? '<p class="coach">全章クリア。続きはランク戦と緊急対応で腕を磨きましょう。</p>' : ''}${btn('home', '', '← ホームへ')}`;
}

const overlay = (body: string) => `<div class="overlay"><div class="dialog wide" role="dialog" aria-modal="true">${body}</div></div>`;

export const briefHtml = (c: Chapter, index: number) => overlay(`<p class="note">受信メール ・ 差出人: ${c.from}</p><h2>${c.title}</h2>
  ${c.mail.map((m) => `<p>${m}</p>`).join('')}<p class="coach"><b>目標:</b> ${c.goal}${c.practice ? '<br>あなたが手を打つまで、相手は待ちます。' : c.kind === 'defend' ? '<br>相手は時間とともに進みます。' : ''}</p>
  <div class="row">${btn('chapter-start', index, '▶ 始める', 'class="primary"')}${btn('close', '', 'あとで')}</div>`);

export const clearHtml = (c: Chapter, index: number, reward: string) => overlay(`<h2>${c.title} クリア</h2><p class="note">差出人: ${c.kind === 'defend' || c.from.startsWith('霧島') ? '霧島(先輩)' : c.from}</p><p>${c.after}</p><p class="note">${reward}</p>
  <div class="row">${index + 1 < CHAPTERS.length ? btn('chapter', index + 1, '次の章へ', 'class="primary"') : ''}${btn('story', '', '章の一覧へ')}${btn('home', '', 'ホームへ')}</div>`);

export const failHtml = (c: Chapter, index: number, tip: string) => overlay(`<h2>目標に届きませんでした</h2><p class="coach"><b>目標:</b> ${c.goal}</p><p>${tip}</p>
  <div class="row">${btn('chapter-start', index, 'もう一度', 'class="primary"')}${btn('story', '', '章の一覧へ')}</div>`);
