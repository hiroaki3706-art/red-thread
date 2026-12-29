// 画面の切り替えと、ハッキングの進行。
import { ACTIONS, ACTION_IDS, act, blocked, createBattle, isOver, puzzleOf, resultOf, simulate, succeeds, type Action, type ActionId, type Battle, type Line } from '../game/battle';
import { HOSTS, HOST_IDS, type ControlId, type HostId, type RealHost, type ToolId } from '../game/content';
import type { Grade, ResponseId } from '../game/incident';
import { solveFrom } from '../game/solver';
import { newWatch, watchController, type Watch } from './watch';
import { CHAPTERS, storyClears } from '../game/story';
import * as story from './story';
import { unlockLevel, unlocked, type UnlockId } from '../game/progress';
import { conditionOf } from '../game/world';
import * as defend from './defend';
import * as operation from './operation';
import * as field from './field';
import { advance, haulOf, ruleOf, STAGES } from '../game/operation';
import { emptyDefense, income, newPlayer, type Command, type Mode, type Outcome, type Player, type Target } from '../game/rules';
import type { Backend, DefenseRecord, Raid, Rank } from '../net/backend';
import { SAVE_KEY } from '../net/local';
import { ACCOUNT_KEY } from '../net/remote';
import * as home from './home';
import { challengeHtml, challengeResultHtml, challengeShare } from './challenge';
import { challengeBattle, challengeWeek, scoreOf } from '../game/challenge';
import { mapSvg } from './map';
import * as ui from './panels';
import { applySettings, loadSettings, saveSettings, type Settings } from './settings';
import { play } from './sound';
import { STEPS, TUTORIAL_SEED } from './tutorial';
import { track } from '../../metrics';

const HELP_KEY = 'ops-help-seen';
const LINE_DELAY: Record<Settings['speed'], number> = { slow: 420, normal: 170, instant: 0 };
const REPLAY_PAUSE = 700;
interface Fight { battle: Battle; raid: Raid | null; actions: Action[]; selected: HostId; finished: boolean; lesson: number | null; story: number | null; challenge: string | null; run?: operation.Run }
interface Replay { battle: Battle; record: DefenseRecord; next: number; selected: HostId }
type Screen =
  | { name: 'title' } | { name: 'home' } | { name: 'defense'; selected: HostId | '' } | { name: 'tools' } | { name: 'targets'; list: Target[] }
  | { name: 'ranked'; editing: boolean } | { name: 'story' } | { name: 'missions' } | { name: 'stats' } | { name: 'codex' } | { name: 'incident'; watch: Watch }
  | { name: 'raid'; fight: Fight } | { name: 'replay'; replay: Replay } | { name: 'logs'; list: DefenseRecord[] } | { name: 'ranking'; list: Rank[] } | { name: 'challenge'; list: Rank[] } | { name: 'operation'; run: operation.Run | null }
  | { name: 'field'; field: field.Field | null };

const WINDOWS: Record<Screen['name'], string> = {
  title: '', home: '受信トレイ', story: 'ストーリー', defense: 'セキュリティ管理', tools: '攻撃ツール', targets: '侵入先の一覧', ranked: 'ランク戦', missions: '依頼',
  stats: '戦績', codex: '図鑑', incident: '緊急対応', raid: '侵入コンソール', replay: '監視ログの再生', logs: '監視ログ', ranking: '全国ランキング', challenge: '今週の標的', operation: '連続潜入', field: '潜入調査',
};

export function startApp(root: HTMLElement, backend: Backend): void {
  root.innerHTML = `<header id="top"></header><main><section id="left"><div id="stage"></div>
      <div id="console"><div class="bar">operator@ops: ~/session</div><div id="log" aria-live="polite"></div><form id="prompt"><span id="ps">$</span><input id="cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="コマンド入力" placeholder="scan web / help"></form><div id="pad"></div></div></section>
      <aside><div class="bar" id="window"></div><div id="panel"></div></aside></main>
    <footer><span id="net"></span><span id="clock"></span></footer>
    <div id="title"></div><div id="modal"></div><div id="toast" role="alert"></div>
    <div id="rotate"><p><b>横向きにしてください</b><br>このゲームは横画面向けです。パソコンでのプレイがおすすめです。</p><button type="button" data-act="portrait">縦のまま遊ぶ</button></div>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector(`#${id}`) as T;
  const input = el<HTMLInputElement>('cmd');
  let settings = loadSettings();
  let player: Player | null = null;
  let records: DefenseRecord[] = [];
  let screen: Screen = { name: 'title' };
  let busy = false;
  let toastTimer = 0;
  let queue: Line[] = [];
  let printer = 0;
  /** 選択画面で答えを待っている操作 */
  let asking: Action | null = null;
  let lastShare = '';
  /** 打った行の履歴(↑↓で呼び出す) */
  const history: string[] = [];
  let historyAt = 0;
  let pad = field.freshPad();
  applySettings(settings);
  track('fortress', 'visit');
  const watching = watchController({
    backend,
    player: () => player,
    setPlayer: (next) => { player = next; },
    settings: () => settings,
    isCurrent: (watch) => screen.name === 'incident' && screen.watch === watch,
    paused: () => Boolean(el('modal').innerHTML),
    render: () => render(),
    clearLog: () => { el('log').innerHTML = ''; },
    write: (line) => write(line),
    sound: (name) => sound(name),
    modal: (html) => modal(html),
    toast: (text) => toast(text),
    run: (task) => run(task),
    clearChapter: (index, proof, extra) => clearChapter(index, proof, extra),
  });

  const sound = (name: Parameters<typeof play>[0]) => play(name, settings.volume);
  const toast = (text: string) => {
    el('toast').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { el('toast').textContent = ''; }, 4500);
  };
  const modal = (html: string) => { el('modal').innerHTML = html; };

  /** 通信中は二度押しを防ぎ、失敗は理由を出す */
  async function run(task: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    document.body.classList.add('busy');
    try {
      await task();
    } catch (error) {
      console.warn(error);
      toast(error instanceof Error ? error.message : '処理できませんでした。もう一度お試しください。');
    } finally {
      busy = false;
      document.body.classList.remove('busy');
      render();
    }
  }

  function panelHtml(p: Player): string {
    const s = screen;
    switch (s.name) {
      case 'title': return '';
      case 'home': return home.inboxHtml(p, records, income(p, Date.now()));
      case 'defense': return ui.defenseHtml(p, s.selected);
      case 'tools': return ui.toolsHtml(p);
      case 'targets': return ui.targetsHtml(s.list);
      case 'ranked': return s.editing ? defend.layoutHtml(p) : home.rankedHtml(p);
      case 'incident': return s.watch.incident ? defend.incidentHtml({ ...s.watch, incident: s.watch.incident, goal: s.watch.story === null ? '' : CHAPTERS[s.watch.story].goal }) : defend.briefingHtml(p);
      case 'story': return story.storyHtml(p);
      case 'missions': return home.missionsHtml(p);
      case 'stats': return home.statsHtml(p);
      case 'codex': return home.codexHtml();
      case 'logs': return ui.logsHtml(s.list, backend.online);
      case 'ranking': return ui.rankingHtml(s.list, backend.online);
      case 'challenge': return challengeHtml(p, s.list, backend.online);
      case 'operation': return operation.hubHtml(p, s.run);
      case 'field': return s.field ? field.panelHtml(s.field) : field.menuHtml(field.load());
      case 'replay': return ui.replayHtml(s.replay.record, s.replay.battle, s.replay.next >= s.replay.record.actions.length && !queue.length);
      case 'raid': {
        const f = s.fight;
        const step = f.lesson === null ? undefined : STEPS[f.lesson];
        return ui.raidHtml({
          operation: f.run ? operation.viewOf(f.run, operation.restore(f.run, p.operation.level).progress, f.battle) : null,
          challenge: f.challenge === null ? null : { score: scoreOf(resultOf(f.battle)), best: player?.challenge.week === f.challenge ? player.challenge.best : 0 },
          stake: f.raid && f.raid.target.mode !== 'ranked' ? f.raid.target.loot : null,
          goal: f.story === null ? '' : CHAPTERS[f.story].goal, battle: f.battle, selected: f.selected, typing: Boolean(queue.length) || f.finished, hints: settings.hints === 'on',
          lesson: step ? { ...step, step: `研修 ${(f.lesson ?? 0) + 1}/${STEPS.length}` } : null,
        });
      }
    }
  }

  /** 追跡がどれだけ迫っているか(0:平常 1:警戒 2:危険) */
  function danger(): number {
    const battle = screen.name === 'raid' && !screen.fight.finished ? screen.fight.battle : screen.name === 'incident' && screen.watch.incident && !screen.watch.incident.over ? screen.watch.incident.battle : null;
    if (screen.name === 'field') {
      const s = screen.field?.session;
      return !s || s.result ? 0 : s.alert >= 70 ? 2 : s.alert >= 40 ? 1 : 0;
    }
    return !battle ? 0 : battle.trace >= 75 ? 2 : battle.trace >= 50 ? 1 : 0;
  }

  /** 危ないほど速くなる心音 */
  let beat = 0;
  window.setInterval(() => {
    const level = Number(document.body.dataset.danger ?? 0);
    beat++;
    if (level === 2 || (level === 1 && beat % 2 === 0)) sound('heart');
  }, 800);

  const shake = () => {
    const stage = el('stage');
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
  };

  function render(): void {
    el('title').innerHTML = screen.name === 'title' ? home.titleHtml(player) : '';
    el('top').innerHTML = ui.topHtml(player, backend.online);
    el('net').textContent = backend.online ? '● 回線: 接続中' : '○ 回線: 端末内(CPU戦)';
    document.body.dataset.screen = screen.name;
    document.body.dataset.danger = String(danger());
    if (!player || screen.name === 'title') return;
    const s = screen;
    const panel = el('panel');
    const scroll = panel.scrollTop;
    el('window').textContent = WINDOWS[s.name];
    panel.innerHTML = panelHtml(player);
    panel.scrollTop = scroll;
    const fight = s.name === 'raid' ? s.fight : s.name === 'replay' ? s.replay : null;
    const layout = s.name === 'ranked' && s.editing;
    const watch = s.name === 'incident' ? s.watch.incident : null;
    const op = s.name === 'field' ? s.field : null;
    if (op) {
      el('stage').innerHTML = field.boardHtml(op);
      const chatBox = el('stage').querySelector('.field-chat')!;
      chatBox.scrollTop = chatBox.scrollHeight;
    } else if (watch) {
      // 守る側に見えるのは、分かった分だけ
      const seen = { ...watch.battle, access: Object.fromEntries(HOST_IDS.map((h) => [h, watch.known[h] ?? 0])) as Record<HostId, number>, scanned: [], taken: [], encrypted: [] };
      el('stage').innerHTML = mapSvg({ mode: 'raid', defense: watch.battle.defense, battle: seen, selected: s.name === 'incident' ? s.watch.selected : '', active: '', attacking: false, target: watch.over ? '' : watch.last?.host ?? '' });
    } else if (fight || s.name === 'defense' || layout) {
      el('stage').innerHTML = mapSvg({
        mode: fight ? 'raid' : 'own',
        defense: fight ? fight.battle.defense : layout ? player.layout : player.defense,
        battle: fight?.battle ?? null,
        selected: fight ? fight.selected : s.name === 'defense' ? s.selected : '',
        active: fight ? fight.selected : '',
        attacking: s.name === 'raid',
      });
      const guide = s.name === 'raid' && s.fight.lesson !== null ? STEPS[s.fight.lesson] : undefined;
      if (guide) el('stage').querySelector(`[data-id="${guide.host}"]`)?.classList.add('guide');
    } else {
      // 描き直しても、読んでいた位置は変えない
      const at = el('stage').querySelector('.dash')?.scrollTop ?? 0;
      el('stage').innerHTML = s.name === 'operation' ? operation.boardHtml(player, s.run) : home.dashboardHtml(player);
      el('stage').querySelector('.dash')!.scrollTop = at;
    }
    el('prompt').hidden = op ? !field.typing() : s.name !== 'raid' && !watch;
    input.placeholder = watch ? 'inspect pc / isolate db / help' : op ? (op.session.auth ? '' : 'curl /staff / help') : 'scan web / help';
    input.type = op?.session.auth ? 'password' : 'text';
    el('ps').textContent = op ? field.prompt(op) : '$';
    const padBox = el('pad');
    const at = padBox.scrollTop;
    // 出力を流している間は、ボタンを消さずに薄くする(画面がガタつかないように)
    padBox.classList.toggle('waiting', Boolean(op && queue.length));
    if (!op || op.session.result) padBox.innerHTML = '';
    else if (!queue.length) padBox.innerHTML = field.padHtml(op, pad);
    padBox.scrollTop = at;
  }

  function show(next: Screen): void {
    stopPrinting();
    watching.stop();
    asking = null;
    screen = next;
    el('log').innerHTML = '';
    el('panel').scrollTop = 0;
  }

  const write = (line: Line) => {
    const row = document.createElement('div');
    row.className = line.kind;
    row.textContent = line.text;
    el('log').append(row);
    el('log').scrollTop = el('log').scrollHeight;
  };

  function stopPrinting(): void {
    clearTimeout(printer);
    printer = 0;
    queue = [];
  }

  /** 端末らしく1行ずつ出し、出し終わったら次へ進む */
  function print(lines: Line[], done: () => void): void {
    queue.push(...lines);
    const step = () => {
      const line = queue.shift();
      if (line) {
        write(line);
        if (line.kind === 'alert') shake();
        if (line.kind === 'ok' || line.kind === 'fail' || line.kind === 'alert') sound(line.kind);
        else sound('key');
      }
      if (!queue.length) {
        printer = 0;
        done();
      } else if (LINE_DELAY[settings.speed]) printer = window.setTimeout(step, LINE_DELAY[settings.speed]);
      else step();
    };
    if (!printer) step();
  }

  function clearChapter(index: number, proof: { actions?: Action[]; grade?: Grade }, extra = ''): void {
    void run(async () => {
      const before = player?.coins ?? 0;
      const result = await backend.command({ type: 'story', chapter: index, ...proof });
      player = result.player;
      const gain = result.player.coins - before;
      track('fortress', 'chapter_clear', `ch-${index + 1}`);
      sound('win');
      modal(story.clearHtml(CHAPTERS[index], index, `${result.error || `報酬: 資金 +${gain} と経験値`}${extra}`));
    });
  }

  function startChapter(index: number): void {
    const chapter = CHAPTERS[index];
    track('fortress', 'start', `ch-${index + 1}`);
    modal('');
    if (chapter.kind === 'defend') {
      const watch: Watch = { ...newWatch(), practice: Boolean(chapter.practice), story: index };
      show({ name: 'incident', watch });
      watching.start(watch);
    } else {
      show({ name: 'raid', fight: { battle: createBattle(chapter.defense, chapter.tools, chapter.seed), raid: null, actions: [], selected: 'web', finished: false, lesson: null, story: index, challenge: null } });
      const { world } = createBattle(chapter.defense, chapter.tools, chapter.seed);
      write({ kind: 'info', text: `許可を受けた侵入テストを開始します。対象: ${world.company}` });
      write({ kind: 'info', text: `目標: ${chapter.goal}。help でコマンド一覧を表示します。` });
    }
    render();
  }

  function operate(action: Action): void {
    if (screen.name !== 'raid' || queue.length || screen.fight.finished) return;
    const fight = screen.fight;
    const lesson = fight.lesson === null ? undefined : STEPS[fight.lesson];
    fight.selected = action.host;
    if (lesson && (action.type !== lesson.type || action.host !== lesson.host)) {
      render();
      return toast(`研修中です。今は「${HOSTS[lesson.host].name}」で「${ACTIONS[lesson.type].name}」をしてください。`);
    }
    const reason = blocked(fight.battle, action);
    const puzzle = reason ? null : puzzleOf(fight.battle, action);
    if (puzzle && action.choice === undefined) {
      asking = action;
      render();
      return modal(ui.choiceHtml(`${ACTIONS[action.type].name}: ${fight.battle.world.hosts[action.host].name}`, puzzle));
    }
    // 研修では失敗させず、手がかりをもう一度読んでもらう
    if (lesson && !succeeds(fight.battle, action)) return toast('それは違うようです。手がかりをもう一度読んでみましょう。');
    const { error, lines } = act(fight.battle, action);
    if (error) {
      write({ kind: 'fail', text: error });
      return toast(error);
    }
    fight.actions.push(action);
    if (fight.run) operation.recordAction(fight.run, fight.actions);
    if (fight.lesson !== null) fight.lesson++;
    print(lines, () => {
      render();
      const b = fight.battle;
      if (fight.lesson !== null) {
        if (fight.lesson >= STEPS.length) completeLesson(fight);
      } else if (isOver(b) || (fight.story === null ? b.taken.includes('db') && b.taken.includes('file') : CHAPTERS[fight.story].check?.(b))) finish(fight);
    });
    render();
  }

  function completeLesson(fight: Fight): void {
    fight.finished = true;
    sound('win');
    const first = player && !player.tutorialDone;
    void run(async () => {
      if (first) player = (await backend.command({ type: 'tutorial' })).player;
      modal(ui.lessonDoneHtml(Boolean(first)));
    });
  }

  function startLesson(): void {
    modal('');
    const tools = newPlayer('lesson', '', 0).tools;
    show({ name: 'raid', fight: { battle: createBattle(emptyDefense(), tools, TUTORIAL_SEED, { reacts: false }), raid: null, actions: [], selected: 'mail', finished: false, lesson: 0, story: null, challenge: null } });
    write({ kind: 'info', text: '研修用の練習環境に接続しました。失敗しても何も失いません。' });
  }

  function finish(fight: Fight): void {
    if (fight.finished) return;
    fight.finished = true;
    render();
    if (fight.run) return finishStage(fight, fight.run);
    const index = fight.story;
    if (fight.challenge !== null) return submitChallenge(fight, fight.challenge);
    if (index === null) return void send(fight);
    const chapter = CHAPTERS[index];
    if (storyClears(chapter, fight.actions)) return clearChapter(index, { actions: fight.actions });
    sound('fail');
    modal(story.failHtml(chapter, index, fight.battle.trace >= 100 ? '追跡されて、集めたデータを失いました。失敗する操作は追跡が大きく進みます。先に脆弱性診断を。' : 'まず偽メールか公開機器の弱点で中に入り、権限昇格と認証情報の収集で奥へ進みましょう。'));
  }

  const openOperation = () => void run(async () => {
    player = await backend.me();
    modal('');
    const saved = operation.loadRun(player);
    if (saved?.active) return enterStage(saved);
    show({ name: 'operation', run: saved });
  });

  const beginOperation = () => void run(async () => {
    const started = await operation.startRun(backend);
    player = started.player;
    if (started.error) return toast(started.error);
    modal('');
    show({ name: 'operation', run: started.run });
  });

  /** 次の社に入る。途中で閉じていた社は、同じ状態から続ける */
  function enterStage(op: operation.Run): void {
    if (!player) return;
    if (!op.active) {
      if (!op.picked) return;
      op.stages.push({ perk: op.picked, actions: [] });
      Object.assign(op, { active: true, picked: null });
      operation.saveRun(op);
    }
    const { battle } = operation.restore(op, player.operation.level);
    if (!battle) return;
    const actions = [...op.stages[op.stages.length - 1].actions];
    const fight: Fight = { battle, raid: null, actions, selected: actions.at(-1)?.host ?? 'web', finished: false, lesson: null, story: null, challenge: null, run: op };
    modal('');
    show({ name: 'raid', fight });
    write({ kind: 'info', text: `${battle.world.company} に接続しました。${actions.length ? '続きから再開します。' : ''}失敗すると戦利品はすべて失われます。` });
    write({ kind: 'info', text: 'help でコマンド一覧を表示します。' });
    if (isOver(battle) || (battle.taken.includes('db') && battle.taken.includes('file'))) finish(fight);
  }

  function finishStage(fight: Fight, op: operation.Run): void {
    if (!player) return;
    const before = operation.restore(op, player.operation.level).progress;
    const perk = op.stages[op.stages.length - 1].perk;
    const after = advance(op.seed, before, perk, fight.battle);
    const gain = haulOf(fight.battle, before.cleared, ruleOf(op.seed, before.cleared), after.perks);
    op.active = false;
    operation.saveRun(op);
    if (after.failed || after.cleared >= STAGES) return settleOperation(op);
    sound('win');
    show({ name: 'operation', run: op });
    modal(operation.stageDoneHtml(before.cleared, gain, after.unbanked, fight.battle.trace));
    render();
  }

  /** 撤収、失敗、全社突破のいずれかで、結果を確定する。送れなければ記録を残す */
  function settleOperation(op: operation.Run): void {
    void run(async () => {
      if (!player) return;
      const progress = operation.restore(op, player.operation.level).progress;
      const coins = player.coins;
      show({ name: 'operation', run: op });
      const sent = await backend.command({ type: 'op-end', stages: op.stages });
      player = sent.player;
      if (sent.error) toast(sent.error);
      operation.saveRun(null);
      show({ name: 'operation', run: null });
      if (sent.error) return;
      sound(progress.failed ? 'fail' : 'win');
      lastShare = operation.shareRun(progress);
      modal(operation.runResultHtml(player, progress, player.coins - coins));
    });
  }

  function submitChallenge(fight: Fight, week: string): void {
    const result = resultOf(fight.battle);
    sound(scoreOf(result) ? 'win' : 'fail');
    lastShare = challengeShare(result, week);
    void run(async () => {
      const sent = await backend.command({ type: 'challenge', week, actions: fight.actions });
      player = sent.player;
      modal(challengeResultHtml(result, player.challenge.best, sent.error));
    });
  }

  function startChallenge(): void {
    if (!player) return;
    const week = challengeWeek(Date.now());
    modal('');
    show({ name: 'raid', fight: { battle: challengeBattle(week), raid: null, actions: [], selected: 'web', finished: false, lesson: null, story: null, challenge: week } });
    write({ kind: 'info', text: `今週の標的に接続しました。静かに、できるだけ多く持ち出してください。` });
    write({ kind: 'info', text: 'help でコマンド一覧を表示します。' });
  }

  const openChallenge = () => void run(async () => {
    player = await backend.me();
    const list = await backend.challengeRanking();
    modal('');
    show({ name: 'challenge', list });
  });

  async function send(fight: Fight): Promise<void> {
    const raid = fight.raid;
    if (!raid) return;
    let outcome: Outcome | null = null;
    await run(async () => {
      const result = await backend.finishRaid(raid.id, fight.actions);
      player = result.player;
      outcome = result.outcome;
    });
    const got = outcome as Outcome | null;
    if (got) sound(got.result.stars ? 'win' : 'fail');
    if (!got) return modal(ui.retryHtml());
    lastShare = ui.shareText(got, raid.target.name);
    modal(ui.resultHtml(got));
    // 経路の探索は少し時間がかかるので、結果を先に出してから足す
    window.setTimeout(() => {
      const best = solveFrom(createBattle(raid.target.defense, raid.tools, raid.seed, raid));
      const slot = el('modal').querySelector('#review');
      if (slot) slot.innerHTML = ui.reviewHtml(createBattle(raid.target.defense, raid.tools, raid.seed, raid), best, got.result);
    }, 50);
  }

  function playNext(replay: Replay): void {
    if (screen.name !== 'replay' || screen.replay !== replay) return;
    const action = replay.record.actions[replay.next];
    if (!action) return render();
    replay.next++;
    replay.selected = action.host;
    print(act(replay.battle, action).lines, () => {
      render();
      window.setTimeout(() => playNext(replay), REPLAY_PAUSE);
    });
  }

  function command(c: Command): void {
    void run(async () => {
      const result = await backend.command(c);
      player = result.player;
      if (result.error) toast(result.error);
      else sound('ok');
    });
  }

  function openField(op: field.Field, resumed: boolean): void {
    modal('');
    pad = field.freshPad();
    show({ name: 'field', field: op });
    if (resumed) op.session.screen.forEach(write);
    write({ kind: 'info', text: resumed ? '調査を再開した。前に読んだ資料は「手帳」にあります。' : `依頼を受けた。対象は ${op.session.case.company}。まずは「公開サイトを見る」から。` });
    render();
    if (field.typing() && window.matchMedia('(pointer: fine)').matches) input.focus();
  }

  function investigate(text: string): void {
    if (screen.name !== 'field' || !screen.field || !text.trim()) return;
    const op = screen.field;
    if (text.trim() === 'clear') { el('log').innerHTML = ''; return; }
    if (!op.session.auth) history.push(text);
    historyAt = history.length;
    const chats = op.session.chat.length;
    const lines = field.submit(op, text);
    if (op.session.chat.length > chats) sound('chat');
    pad = field.freshPad();
    el('pad').scrollTop = 0;
    print(lines, () => {
      render();
      if (!op.session.result) return;
      sound(op.session.result === 'win' ? 'win' : 'fail');
      lastShare = field.shareText(op);
      modal(field.resultHtml(op));
    });
    render();
  }

  /** 端末に打たれた文字を、操作に直す */
  function typed(text: string): void {
    const [verb = '', target = '', number = ''] = text.trim().toLowerCase().split(/\s+/);
    if (screen.name === 'incident' && screen.watch.incident) return watching.typed(screen.watch, verb, target);
    if (!verb || screen.name !== 'raid') return;
    const battle = screen.fight.battle;
    if (verb === 'help') {
      write({ kind: 'info', text: `コマンド: ${ACTION_IDS.join(' ')} / hosts / clear / exit` });
      write({ kind: 'info', text: '例) scan web   exploit web 2(2番目の脆弱性を使う)' });
      return;
    }
    if (verb === 'clear') { el('log').innerHTML = ''; return; }
    if (verb === 'hosts') {
      HOST_IDS.filter((h) => h !== 'decoy' || battle.defense.controls.honeypot).forEach((h) => write({ kind: 'info', text: `${h.padEnd(6)} ${HOSTS[h].ip.padEnd(14)} ${HOSTS[h].domain}` }));
      return;
    }
    if (verb === 'exit') return disconnect();
    const host = (target || screen.fight.selected) as HostId;
    if (!ACTION_IDS.includes(verb as ActionId) || !(host in HOSTS)) return write({ kind: 'fail', text: `${verb}: コマンドが見つかりません。help で一覧を表示します。` });
    operate({ type: verb as ActionId, host, ...(number ? { choice: Number(number) - 1 } : {}) });
  }

  function disconnect(): void {
    if (screen.name !== 'raid') return;
    const fight = screen.fight;
    if (fight.run) {
      const op = fight.run;
      if (!fight.actions.length) {
        show({ name: 'operation', run: op });
        return render();
      }
      const got = resultOf(fight.battle).percent;
      return modal(ui.confirmHtml(got ? 'この会社から撤退しますか？' : '何も持ち出していません',
        got ? '今の持ち出し分を戦利品にして、この会社を終えます。' : 'このまま切断すると失敗になり、持ち出し中の戦利品をすべて失います。', 'disconnect-now', got ? '切断して確定' : '諦めて切断'));
    }
    if (fight.lesson !== null || !fight.actions.length) return goHome();
    if (fight.story !== null) return finish(fight);
    if (settings.confirm === 'on') modal(ui.confirmHtml('接続を切りますか？', '今の戦果で確定します。', 'disconnect-now', '切断する'));
    else finish(fight);
  }

  function goHome(): void {
    modal('');
    void run(async () => {
      player = await backend.me();
      records = await backend.defenses();
      show({ name: 'home' });
    });
  }

  const find = (mode: Mode) => void run(async () => {
    const list = await backend.targets(mode);
    modal('');
    show({ name: 'targets', list });
  });

  const storageKey = () => (backend.online ? ACCOUNT_KEY : SAVE_KEY);

  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-act]');
    if (!button || (button as HTMLButtonElement).disabled || busy) return;
    const { act: name = '', id = '' } = button.dataset;
    const s = screen;
    sound('key');
    // 攻撃の途中で別の画面へ移ると戦果が宙に浮くので、切断を通してもらう
    if (s.name === 'raid' && s.fight.lesson === null && !s.fight.run && !s.fight.finished && s.fight.actions.length && name === 'home') return disconnect();
    if (player && (name === 'incident' || name === 'ranked') && !unlocked(player, name as UnlockId)) {
      return toast(`レベル${unlockLevel(name as UnlockId)}で解放されます。${name === 'incident' ? 'チュートリアルか、通常ハッキングで経験値がもらえます。' : '通常ハッキングや緊急対応で経験値を集めましょう。'}`);
    }
    switch (name) {
      case 'portrait': document.body.classList.add('allow-portrait'); return;
      case 'enter': goHome(); return;
      case 'close': asking = null; modal(''); localStorage.setItem(HELP_KEY, '1'); return;
      case 'choose': {
        const action = asking;
        asking = null;
        modal('');
        if (action) operate({ ...action, choice: Number(id) });
        return;
      }
      case 'help': modal(ui.helpHtml()); return;
      case 'settings': modal(ui.settingsHtml(settings, player)); return;
      case 'set': {
        const [key, value] = id.split(':');
        settings = { ...settings, [key]: value };
        saveSettings(settings);
        applySettings(settings);
        modal(ui.settingsHtml(settings, player));
        break;
      }
      case 'rename': void run(async () => { player = (await backend.command({ type: 'rename' })).player; modal(ui.settingsHtml(settings, player)); }); return;
      case 'export': {
        const code = btoa(encodeURIComponent(localStorage.getItem(storageKey()) ?? ''));
        navigator.clipboard.writeText(code).then(() => toast('引き継ぎコードをコピーしました。'), () => { el<HTMLInputElement>('code').value = code; toast('コピーできませんでした。欄の文字を選んで保存してください。'); });
        return;
      }
      case 'import':
        try {
          const text = decodeURIComponent(atob(el<HTMLInputElement>('code').value.trim()));
          const value = JSON.parse(text) as { secret?: string; player?: unknown };
          if (backend.online ? !value.secret : !value.player) throw new Error('wrong kind');
          localStorage.setItem(storageKey(), text);
          location.reload();
        } catch {
          toast('引き継ぎコードが正しくありません。コピーし直して貼り付けてください。');
        }
        return;
      case 'reset': modal(ui.confirmHtml('データを消しますか？', 'この端末の進み具合は元に戻せません。必要なら先に引き継ぎコードをコピーしてください。', 'reset-now', '消してやり直す')); return;
      case 'reset-now': localStorage.removeItem(storageKey()); location.reload(); return;
      case 'home': goHome(); return;
      case 'tutorial': startLesson(); break;
      case 'defense': modal(''); show({ name: 'defense', selected: '' }); break;
      case 'unselect': if (s.name === 'defense') s.selected = ''; break;
      case 'tools': case 'missions': case 'stats': case 'codex': show({ name }); break;
      case 'story': modal(''); show({ name: 'story' }); break;
      case 'chapter': modal(story.briefHtml(CHAPTERS[Number(id)], Number(id))); return;
      case 'chapter-start': startChapter(Number(id)); return;
      case 'advice': if (s.name === 'incident') s.watch.showAdvice = true; break;
      case 'advised': {
        const [response, host] = id.split(':');
        if (s.name !== 'incident') return;
        s.watch.selected = host as HostId;
        watching.counter(s.watch, response as ResponseId, host as HostId);
        return;
      }
      case 'incident-wait': if (s.name === 'incident' && !s.watch.cooling) watching.practiceTurn(s.watch); return;
      case 'ranked': modal(''); show({ name: 'ranked', editing: false }); break;
      case 'ranked-edit': show({ name: 'ranked', editing: true }); break;
      case 'ranked-find': find('ranked'); return;
      case 'targets': find('casual'); return;
      case 'layout': {
        const [group, key, delta] = id.split(':');
        command({ type: 'layout', key: `${group}:${key}`, delta: delta === '1' ? 1 : -1 });
        return;
      }
      case 'claim': command({ type: 'claim', mission: id }); return;
      case 'incident': modal(''); show({ name: 'incident', watch: newWatch() }); break;
      case 'incident-start': if (s.name === 'incident') { s.watch.practice = id === 'practice'; watching.start(s.watch); render(); } return;
      case 'respond': if (s.name === 'incident') watching.counter(s.watch, id as ResponseId, s.watch.selected); return;
      case 'host': {
        const host = id as HostId;
        if (s.name === 'incident') s.watch.selected = host;
        else if (s.name === 'raid') s.fight.selected = host;
        else if (s.name === 'defense') s.selected = host;
        else return;
        break;
      }
      case 'buy': {
        const [kind, what, stat] = id.split(':');
        if (kind === 'harden') command({ type: 'harden', host: what as RealHost, stat: stat as 'patch' | 'password' });
        else if (kind === 'control') command({ type: 'control', control: what as ControlId });
        else command({ type: 'tool', tool: what as ToolId });
        return;
      }
      case 'collect': command({ type: 'collect' }); return;
      case 'raid':
        void run(async () => {
          const raid = await backend.startRaid(id);
          show({ name: 'raid', fight: { battle: createBattle(raid.target.defense, raid.tools, raid.seed, raid), raid, actions: [], selected: 'web', finished: false, lesson: null, story: null, challenge: null } });
          write({ kind: 'info', text: `接続を匿名化しました。対象: ${raid.target.name} の社内ネットワーク(${raid.target.mode === 'ranked' ? 'ランク戦' : '通常戦'})` });
          if (screen.name === 'raid') {
            const { world } = screen.fight.battle;
            const condition = conditionOf(raid.seed);
            write({ kind: 'info', text: `業種: ${world.kind}(${world.company}) / 状況: ${condition.name}。${condition.text}` });
          }
          write({ kind: 'info', text: 'help でコマンド一覧を表示します。' });
          if (window.matchMedia('(pointer: fine)').matches) window.setTimeout(() => input.focus(), 0);
        });
        return;
      case 'op': if (s.name === 'raid') operate({ type: id as ActionId, host: s.fight.selected }); return;
      case 'disconnect': disconnect(); return;
      case 'share': navigator.clipboard.writeText(lastShare).then(() => toast('結果をコピーしました。'), () => toast('コピーできませんでした。ブラウザのコピーの許可を確認してください。')); return;
      case 'disconnect-now': modal(''); if (s.name === 'raid') finish(s.fight); return;
      case 'resend': modal(''); if (s.name === 'raid') void send(s.fight); return;
      case 'logs': void run(async () => { player = await backend.me(); records = await backend.defenses(); show({ name: 'logs', list: records }); }); return;
      case 'replay': {
        const record = s.name === 'logs' ? s.list.find((d) => d.id === id) : undefined;
        if (!record) return;
        const replay: Replay = { battle: simulate(record.defense, record.tools, [], record.seed, record), record, next: 0, selected: 'web' };
        show({ name: 'replay', replay });
        render();
        playNext(replay);
        return;
      }
      case 'field': modal(''); show({ name: 'field', field: null }); break;
      case 'field-daily': openField(field.start('daily'), false); return;
      case 'field-random': openField(field.start('random'), false); return;
      case 'field-resume': {
        const saved = field.load();
        if (saved) openField(saved, true);
        return;
      }
      case 'field-type': if (!queue.length) investigate(id); return;
      case 'field-menu': pad.menu = id; el('pad').scrollTop = 0; break;
      case 'field-pick': {
        const [part, value] = id.split(':');
        pad[part === 'word' ? 'word' : 'number'] = value;
        break;
      }
      case 'field-input': field.toggleTyping(); break;
      case 'field-doc': if (s.name === 'field' && s.field) modal(field.docHtml(s.field, Number(id))); return;
      case 'field-hint': if (s.name === 'field' && s.field) write({ kind: 'ok', text: `先輩: ${field.hint(s.field)}` }); return;
      case 'field-quit': modal(ui.confirmHtml('この依頼を断りますか？', '途中の調査は消えます。', 'field-quit-now', '断る')); return;
      case 'field-quit-now': modal(''); field.discard(); show({ name: 'field', field: null }); break;
      case 'challenge': openChallenge(); return;
      case 'operation': openOperation(); return;
      case 'op-start': beginOperation(); return;
      case 'op-perk':
        if (s.name !== 'operation' || !s.run) return;
        s.run.picked = id as operation.Run['picked'];
        operation.saveRun(s.run);
        break;
      case 'op-enter':
        if (s.name !== 'operation' || !s.run) return;
        enterStage(s.run);
        break;
      case 'op-bank': if (s.name === 'operation' && s.run) settleOperation(s.run); return;
      case 'challenge-start': startChallenge(); break;
      case 'ranking': void run(async () => show({ name: 'ranking', list: await backend.ranking() })); return;
      default: return;
    }
    render();
  });

  el('prompt').addEventListener('submit', (event) => {
    event.preventDefault();
    if (queue.length) return;
    const text = input.value;
    input.value = '';
    if (screen.name === 'field') return investigate(text);
    typed(text);
  });

  input.addEventListener('keydown', (event) => {
    if (screen.name !== 'field' || !screen.field || screen.field.session.auth || event.isComposing) return;
    if (event.key === 'Tab' && input.value) {
      event.preventDefault();
      input.value = field.complete(screen.field, input.value);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      historyAt = Math.max(0, Math.min(history.length, historyAt + (event.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[historyAt] ?? '';
    }
  });

  root.addEventListener('input', (event) => {
    if (screen.name !== 'field' || !screen.field || (event.target as Element).id !== 'memo') return;
    screen.field.memo = (event.target as HTMLTextAreaElement).value;
    if (!field.save(screen.field)) toast('メモを保存できませんでした。ブラウザの保存容量を確認してください。');
  });

  // 数字キーで機器や選択肢を選び、Enter か Space で図の機器を押せるようにする
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (asking) {
      el('modal').querySelectorAll<HTMLButtonElement>('.choices button')[Number(event.key) - 1]?.click();
      return;
    }
    const focused = (event.target as Element).closest?.('.node');
    if (focused && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      focused.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }
    if (screen.name === 'operation' && !el('modal').innerHTML) {
      el('panel').querySelectorAll<HTMLButtonElement>('.perk')[Number(event.key) - 1]?.click();
      return;
    }
    const host = HOST_IDS[Number(event.key) - 1];
    if (screen.name === 'raid' && host && (host !== 'decoy' || screen.fight.battle.defense.controls.honeypot)) {
      screen.fight.selected = host;
      render();
    }
  });

  const tick = () => { el('clock').textContent = new Date().toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
  tick();
  window.setInterval(tick, 15_000);
  render();
  void run(async () => { player = await backend.me(); }).then(() => {
    if (!player) el('title').innerHTML = '<div class="title"><p class="error">読み込めませんでした。通信状態を確かめてください。</p><button type="button" onclick="location.reload()">もう一度読み込む</button></div>';
  });
}
