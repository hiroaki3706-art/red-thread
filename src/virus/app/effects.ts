// 画面の演出と偽の警告。
import { sfx } from '../../audio';

const BOOT_MS = 1400;

export function glitch(): void {
  document.body.classList.remove('glitch');
  void document.body.offsetWidth;
  document.body.classList.add('glitch');
}

/** 再起動の間だけ黒い画面を重ねる。操作は下の画面がそのまま受ける */
export function bootScreen(): void {
  document.querySelector('.booting')?.remove();
  const el = document.createElement('div');
  el.className = 'booting';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<p>再起動しています…</p><div class="spinner"></div>';
  document.body.append(el);
  window.setTimeout(() => el.remove(), BOOT_MS);
}

export function clearPopups(): void {
  document.querySelectorAll('.scam').forEach((el) => el.remove());
}

/** 偽の警告。本物そっくりのボタンを押すと被害が出る */
export function scamPopup(): void {
  if (document.querySelectorAll('.scam').length >= 3) return;
  const el = document.createElement('div');
  el.className = 'scam window';
  const offset = document.querySelectorAll('.scam').length * 18;
  el.style.margin = `${offset}px 0 0 ${offset}px`;
  el.innerHTML = `<div class="titlebar"><span>⚠️ Windows セキュリティ警告</span><button data-scam="close" aria-label="閉じる">✕</button></div>
    <div class="window-body"><p><b>ウイルスが5件検出されました！</b><br>今すぐ下のボタンで駆除してください。</p><button data-scam="trap" class="primary">今すぐ駆除する</button></div>`;
  document.body.append(el);
  sfx.error();
}
