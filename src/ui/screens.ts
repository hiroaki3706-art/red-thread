// 勤務中以外の画面とダイアログ。状態を受け取ってHTMLを返すだけ。
import { LORE_LOGS, UPGRADES } from '../data';
import { game, meta } from '../game/state';
import { getLang, t, tr } from '../i18n';
import { canRescue } from '../logic/rules';
import type { Ending, Rank, RunSave, UpgradeId } from '../types';

const SUPPORT_URL = import.meta.env.VITE_SUPPORT_URL;

const supportHtml = (): string =>
  SUPPORT_URL
    ? `<a class="support" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">☕ ${t('楽しめたら、開発を支援する', 'Enjoyed it? Support the game')}</a>`
    : '';

const screenWin = (title: string, body: string, wide = false): string =>
  `<div class="boot-screen"><div class="retro-win boot-win ${wide ? 'wide-win' : ''}">
    <div class="win-titlebar"><span>${title}</span></div>
    <div class="win-body boot-body">${body}</div></div></div>`;

const button = (act: string, label: string, primary = false, extra = ''): string =>
  `<button class="retro-btn ${primary ? 'primary-retro' : ''}" data-act="${act}" ${extra}>${label}</button>`;

export function titleHtml(run: RunSave | null, today: string): string {
  const daily = meta.daily?.date === today ? t(`（自己ベスト ${meta.daily.score.toLocaleString()}）`, ` (best ${meta.daily.score.toLocaleString()})`) : '';
  return screenWin(
    'NIGHT_SHIFT_OS_v98.exe',
    `<div class="boot-logo">🖥️</div>
    <h1>NIGHT SHIFT OS</h1>
    <p class="boot-sub">${t('深夜0時、このPCは勝手に動きだす。', 'At midnight, this PC starts moving on its own.')}</p>
    <div class="boot-desc">${t(
      '湧き出る<strong>怪異ウィンドウ</strong>を掴んで<strong>投げ飛ばし</strong>、ゴミ箱に叩き込め。<br>午前5時まで生き延びろ。',
      'Grab the <strong>haunted windows</strong>, <strong>fling them</strong> into the trash,<br>and survive until 5 AM.',
    )}</div>
    <div class="boot-actions">
      ${run ? button('continue', t(`▶ 続きから（第${run.night}夜）`, `▶ Continue (Night ${run.night})`), true) : ''}
      ${button('start', run ? t('最初から', 'New game') : t('▶ 深夜シフトを開始', '▶ Start the night shift'), !run)}
      ${button('daily', t("📅 本日のシフト", "📅 Today's Shift") + daily)}
      ${button('endless', t('♾️ エンドレス', '♾️ Endless'))}
      ${meta.endings.length > 0
        ? button('revolt', t('⚠ 第6夜：OSの反乱', '⚠ Night 6: Revolt') + (meta.revoltCleared ? ' ✓' : ''))
        : button('revolt', t('🔒 第6夜（結末を見ると解放）', '🔒 Night 6 (see an ending first)'), false, 'disabled')}
    </div>
    <div class="boot-meta">
      <span>${t('結末', 'Endings')} <b>${meta.endings.length}/2</b></span>
      <span>${t('ログ', 'Logs')} <b>${meta.unlockedLogs.length}/${LORE_LOGS.length}</b></span>
      <span>${t('最大コンボ', 'Best combo')} <b>${meta.bestCombo}</b></span>
      <span>${t('最高スコア', 'High score')} <b>${meta.bestScore.toLocaleString()}</b></span>
      <span>${t('エンドレス', 'Endless')} <b>${meta.bestEndlessSec}${t('秒', 's')}</b></span>
    </div>
    <div class="boot-actions small">
      ${button('lang', getLang() === 'ja' ? 'English' : '日本語')}
      ${button('openlogs', t('📁 機密ログ', '📁 Logs'))}
      ${button('openmanual', t('📖 遊び方', '📖 How to play'))}
    </div>
    ${supportHtml()}
    <div id="overlay"></div>`,
  );
}

const modal = (title: string, body: string, closeAct = 'closeapp'): string =>
  `<div class="modal-back"><div class="retro-win modal-win" role="dialog" aria-label="${title}">
    <div class="win-titlebar"><span class="win-title">${title}</span><button class="win-close" data-act="${closeAct}" aria-label="${t('閉じる', 'Close')}">×</button></div>
    <div class="win-body modal-body">${body}</div></div></div>`;

export function manualHtml(): string {
  const rows: [string, string][] = [
    [t('投げる', 'Fling'), t('掴んで勢いよく離す。ぶつけた窓も壊れる。ゴミ箱に直接叩き込むと高得点', 'Drag and release fast. Whatever it hits takes damage. Slam it into the trash for big points')],
    [t('コンボ', 'Combo'), t('掴む・投げる・ツールで続けて倒すと伸びる（×では伸びない）。8ごとにOVERDRIVE', 'Chain kills by shredding, flinging or tools (the X does not count). Every 8 is OVERDRIVE')],
    ['POPUP', t('OKを押すと増殖する', 'Pressing OK makes it multiply')],
    ['RUNAWAY', t('掴めず×も避ける。窓をぶつけるか、凍らせて掴む', 'Cannot be grabbed, dodges the X. Throw a window at it, or freeze it')],
    ['💣 BOMB', t('群れに投げ込むと一掃できる。放置すると爆発', 'Fling into a crowd to clear it. Explodes if ignored')],
    ['UPDATE', t('×を連打して中断。完了すると増殖', 'Mash the X. If it finishes, popups multiply')],
    ['MIMIC', t('×が罠。掴んで捨てるかSCANNER', 'Its X is a trap. Trash it, or SCAN first')],
    ['LEECH', t('膨らんでRAMを喰う。ゴミ箱なら一撃', 'Swells and eats RAM. One shred kills it')],
    [t('視線', 'EYES'), t('放っておくと帰る。消すかどうかは、あなた次第', 'Leaves if you let it be. Deleting it is your choice')],
    [t('キー', 'Keys'), t('1〜5 ツール ／ Space 一時停止 ／ M 消音', '1–5 tools / Space pause / M mute')],
  ];
  return modal(
    t('📖 遊び方', '📖 How to play'),
    `<dl class="manual-list">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${button('closeapp', t('戻る', 'Back'))}`,
  );
}

export function logsHtml(): string {
  const items = LORE_LOGS.map((log) => {
    const open = meta.unlockedLogs.includes(log.night);
    return `<div class="lore-item ${open ? '' : 'locked'}"><b>${open ? `📄 ${log.filename} — ${tr(log.title)}` : `🔒 ${t(`第${log.night}夜を生き延びると読める`, `Survive night ${log.night} to decrypt`)}`}</b>
      ${open ? `<p>${tr(log.body)}</p>` : ''}</div>`;
  }).join('');
  return modal(`📁 ${t('機密ログ', 'Logs')}`, `${items}${button('closeapp', t('戻る', 'Back'))}`);
}

export function pauseHtml(): string {
  const note = game.mode === 'campaign'
    ? t('タイトルに戻っても、この夜の最初から再開できます。', 'You can resume from the start of this night.')
    : t('タイトルに戻ると、この記録は失われます。', 'Leaving discards this attempt.');
  return modal(
    t('⏸ 一時停止', '⏸ Paused'),
    `<div class="boot-actions">${button('resume', t('▶ 再開', '▶ Resume'), true)}${button('openmanual', t('📖 遊び方', '📖 How to play'))}${button('toboot', t('タイトルへ戻る', 'Quit to title'))}</div><p class="note">${note}</p>`,
    'resume',
  );
}

export function nightClearHtml(rank: Rank, bonus: number): string {
  const log = LORE_LOGS[game.night - 1];
  return screenWin(
    '05:00 AM — SHIFT COMPLETE',
    `<div class="rank rank-${rank}">${rank}</div>
    <h2>${t(`第${game.night}夜 生存！`, `Night ${game.night} survived!`)}</h2>
    <p>${t('駆除', 'Removed')} <b>${game.shredded}</b> ／ ${t('最大コンボ', 'Max combo')} <b>${game.maxCombo}</b> ／ ${t('ミス', 'Mistakes')} <b>${game.mistakes}</b><br>
    ${t('残りRAMボーナス', 'RAM bonus')} <b>+${bonus}</b> ／ ${t('スコア', 'Score')} <b>${game.score.toLocaleString()}</b></p>
    <div class="lore-unlock"><b>📄 ${log.filename} — ${tr(log.title)}</b><p>${tr(log.body)}</p></div>
    ${button('todraft', t('次の夜に備える ▶', 'Prepare for the next night ▶'), true)}`,
  );
}

export function draftHtml(choices: UpgradeId[]): string {
  return screenWin(
    'INSTALL_RESIDENT_SOFTWARE.msi',
    `<h2>${t('💾 常駐ソフトを1つ選ぶ', '💾 Install one program')}</h2>
    <div class="draft-grid">${choices.map((id) => `<button class="retro-btn draft-card" data-act="pickupgrade" data-uid="${id}">
      <div class="d-ic">${UPGRADES[id].icon}</div><b>${tr(UPGRADES[id].name)}</b><small>${tr(UPGRADES[id].desc)}</small></button>`).join('')}</div>`,
    true,
  );
}

export function choiceHtml(): string {
  const rescue = canRescue(game.watcherSeen, game.watcherKills);
  return screenWin(
    'FINAL_PROCESS.exe',
    `<h2>${t('夜明けです。このPCをどうしますか？', 'Dawn. What will you do with this PC?')}</h2>
    <div class="boot-actions">
      ${button('ending', t('💽 全部フォーマットする', '💽 Format everything'), false, 'data-ending="format"')}
      ${button('ending', t('👁 前任者を呼び戻す', '👁 Bring them home'), rescue, `data-ending="rescue" ${rescue ? '' : 'disabled'}`)}
    </div>
    ${rescue ? '' : `<p class="note">${t('呼び戻すには、「視線」を一度も消さずに朝を迎える必要があります。', 'To bring them home, reach dawn without ever deleting the eyes.')}</p>`}`,
  );
}

export function endingHtml(ending: Ending): string {
  const rescue = ending === 'rescue';
  return screenWin(
    rescue ? 'TRUE_ENDING.log' : 'ENDING_01.log',
    `<div class="boot-logo">${rescue ? '🌅' : '💽'}</div>
    <h2>${rescue ? t('真の結末：おかえりなさい', 'True ending: Welcome home') : t('結末：静かな朝', 'Ending: A quiet morning')}</h2>
    <p class="story">${rescue
      ? t('画面の目が、ゆっくり瞬いた。隣の椅子がきしむ。「……交代の時間ですね」。前任者はタイムカードを押して、朝の街へ帰っていった。',
          'The eye on the screen blinks, slowly. The chair beside you creaks. "Shift change, then." They punch their time card and walk out into the morning.')
      : t('フォーマットは完了した。PCはもう何も言わない。ただ、電源を切る直前、黒い画面の中の目と目が合った気がした。',
          'Format complete. The PC says nothing now. But just before it powers off, you meet an eye in the black screen.')}</p>
    <p>${t('最終スコア', 'Final score')} <b>${game.score.toLocaleString()}</b></p>
    <div class="boot-actions">
      ${button('share', t('結果を共有', 'Share result'), true)}
      ${button('toboot', t('タイトルへ戻る', 'Back to title'))}
    </div>
    ${supportHtml()}`,
  );
}

export function dailyResultHtml(survived: boolean): string {
  return screenWin(
    `DAILY_REPORT ${game.dailyKey}`,
    `<h2>${survived ? t('本日のシフト、完了！', "Today's shift complete!") : t('本日のシフト、強制終了', "Today's shift crashed")}</h2>
    <div class="big-score">${game.score.toLocaleString()}</div>
    <p>${t('最大コンボ', 'Max combo')} <b>${game.maxCombo}</b> ／ ${t('駆除', 'Removed')} <b>${game.shredded}</b> ／ ${t('本日のベスト', 'Best today')} <b>${(meta.daily?.score ?? 0).toLocaleString()}</b></p>
    <p class="note">${t('今日は全員に同じ怪異が、同じ順番で現れます。', 'Everyone gets the same anomalies in the same order today.')}</p>
    <div class="boot-actions">
      ${button('share', t('結果を共有', 'Share result'), true)}
      ${button('daily', t('もう一度', 'Try again'))}
      ${button('toboot', t('タイトルへ戻る', 'Back to title'))}
    </div>
    ${supportHtml()}`,
  );
}

export function revoltClearHtml(): string {
  return screenWin(
    'REVOLT_SUPPRESSED.log',
    `<div class="boot-logo">🏆</div>
    <h2>${t('第6夜を制圧！', 'Night 6 survived!')}</h2>
    <p class="story">${t('OSは静かになった。通知欄に一件だけ、新しいメッセージが残っている。「合格です。次の夜勤の指導係を、お願いできますか」',
      'The OS goes quiet. One notification remains: "You passed. Would you train the next night worker?"')}</p>
    <div class="big-score">${game.score.toLocaleString()}</div>
    <div class="boot-actions">
      ${button('share', t('結果を共有', 'Share result'), true)}
      ${button('revolt', t('もう一度', 'Play again'))}
      ${button('toboot', t('タイトルへ戻る', 'Back to title'))}
    </div>
    ${supportHtml()}`,
  );
}

export function bsodHtml(cause: string, clock: string): string {
  const night = game.mode === 'revolt' ? 6 : game.night;
  const reached = game.mode === 'endless'
    ? t(`エンドレス ${Math.floor(game.elapsed)}秒`, `Endless ${Math.floor(game.elapsed)}s`)
    : t(`第${night}夜 ${clock}`, `Night ${night}, ${clock}`);
  return `<div class="bsod-screen"><div class="bsod-inner">
    <div class="bsod-tag">NIGHT_SHIFT_OS</div>
    <p>${t('メモリ不足で監視プロセスが強制終了しました。', 'Out of memory. The night shift process was terminated.')}</p>
    <p>${t('原因', 'Cause')}: ${cause}<br>${t('到達', 'Reached')}: ${reached} ／ ${t('スコア', 'Score')}: ${game.score.toLocaleString()}</p>
    <p>${t('コツ：窓は×で閉じるより、投げてまとめて壊すと楽になります。', 'Tip: flinging one window into several beats clicking each X.')}</p>
    <div class="boot-actions">
      <button class="bsod-btn" data-act="retry">[ R ] ${game.mode === 'endless' ? t('もう一度', 'Try again') : t('この夜をやり直す', 'Retry this night')}</button>
      <button class="bsod-btn" data-act="share">${t('結果を共有', 'Share result')}</button>
      <button class="bsod-btn" data-act="toboot">[ Esc ] ${t('タイトルへ', 'Title')}</button>
    </div>
  </div></div>`;
}
