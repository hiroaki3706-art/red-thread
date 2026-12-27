// 画面の切り替えと、ハッキングの進行。
import { ACTIONS, ACTION_IDS, act, blocked, createBattle, isOver, puzzleOf, simulate, succeeds, type Action, type ActionId, type Battle, type Line } from '../game/battle';
import { HOSTS, HOST_IDS, type ControlId, type HostId, type RealHost, type ToolId } from '../game/content';
import { RESPONSES, RESPONSE_IDS, attackerTurn, respond, startIncident, type Grade, type Incident, type ResponseId } from '../game/incident';
import { CHAPTERS, storyClears } from '../game/story';
import * as story from './story';
import { levelOf, unlockLevel, unlocked, type UnlockId } from '../game/progress';
import { conditionOf } from '../game/world';
import * as defend from './defend';
import { emptyDefense, income, newPlayer, type Command, type Mode, type Outcome, type Player, type Target } from '../game/rules';
import type { Backend, DefenseRecord, Raid, Rank } from '../net/backend';
import { SAVE_KEY } from '../net/local';
import { ACCOUNT_KEY } from '../net/remote';
import * as home from './home';
import { mapSvg } from './map';
import * as ui from './panels';
import { applySettings, loadSettings, saveSettings, type Settings } from './settings';
import { play } from './sound';
import { STEPS, TUTORIAL_SEED } from './tutorial';

const HELP_KEY = 'ops-help-seen';
const LINE_DELAY: Record<Settings['speed'], number> = { slow: 420, normal: 170, instant: 0 };
const REPLAY_PAUSE = 700;
const TEMPO: Record<Settings['tempo'], number> = { slow: 11_000, normal: 8000, fast: 5500 };
const RESPONSE_COOLDOWN = 2500;
/** 練習では、自分の手の少し後に相手が動く */
const PRACTICE_PAUSE = 900;

interface Fight { battle: Battle; raid: Raid | null; actions: Action[]; selected: HostId; finished: boolean; lesson: number | null; story: number | null }
interface Watch { incident: Incident | null; selected: HostId; cooling: boolean; practice: boolean; story: number | null; showAdvice: boolean }
const newWatch = (): Watch => ({ incident: null, selected: 'pc', cooling: false, practice: true, story: null, showAdvice: false });
interface Replay { battle: Battle; record: DefenseRecord; next: number; selected: HostId }
type Screen =
  | { name: 'title' } | { name: 'home' } | { name: 'defense'; selected: HostId | '' } | { name: 'tools' } | { name: 'targets'; list: Target[] }
  | { name: 'ranked'; editing: boolean } | { name: 'story' } | { name: 'missions' } | { name: 'stats' } | { name: 'codex' } | { name: 'incident'; watch: Watch }
  | { name: 'raid'; fight: Fight } | { name: 'replay'; replay: Replay } | { name: 'logs'; list: DefenseRecord[] } | { name: 'ranking'; list: Rank[] };

const WINDOWS: Record<Screen['name'], string> = {
  title: '', home: '受信トレイ', story: 'ストーリー', defense: 'セキュリティ管理', tools: '攻撃ツール', targets: '侵入先の一覧', ranked: 'ランク戦', missions: '依頼',
  stats: '戦績', codex: '図鑑', incident: '緊急対応', raid: '侵入コンソール', replay: '監視ログの再生', logs: '監視ログ', ranking: '全国ランキング',
};

export function startApp(root: HTMLElement, backend: Backend): void {
  root.innerHTML = `<header id="top"></header><main><section id="left"><div id="stage"></div>
      <div id="console"><div class="bar">operator@ops: ~/session</div><div id="log" aria-live="polite"></div><form id="prompt"><span>$</span><input id="cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="コマンド入力" placeholder="scan web / help"></form></div></section>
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
  let attack = 0;
  applySettings(settings);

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
      case 'replay': return ui.replayHtml(s.replay.record, s.replay.battle, s.replay.next >= s.replay.record.actions.length && !queue.length);
      case 'raid': {
        const f = s.fight;
        const step = f.lesson === null ? undefined : STEPS[f.lesson];
        return ui.raidHtml({
          goal: f.story === null ? '' : CHAPTERS[f.story].goal, battle: f.battle, selected: f.selected, typing: Boolean(queue.length) || f.finished, hints: settings.hints === 'on',
          lesson: step ? { ...step, step: `研修 ${(f.lesson ?? 0) + 1}/${STEPS.length}` } : null,
        });
      }
    }
  }

  function render(): void {
    el('title').innerHTML = screen.name === 'title' ? home.titleHtml(player) : '';
    el('top').innerHTML = ui.topHtml(player, backend.online);
    el('net').textContent = backend.online ? '● 回線: 接続中' : '○ 回線: 端末内(CPU戦)';
    document.body.dataset.screen = screen.name;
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
    if (watch) {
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
      el('stage').innerHTML = home.dashboardHtml(player);
      el('stage').querySelector('.dash')!.scrollTop = at;
    }
    el('prompt').hidden = s.name !== 'raid' && !watch;
    input.placeholder = watch ? 'inspect pc / isolate db / help' : 'scan web / help';
  }

  function show(next: Screen): void {
    stopPrinting();
    window.clearTimeout(attack);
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

  /** 攻撃者が1手進み、終わっていれば結果を出す */
  function advance(watch: Watch): void {
    if (!watch.incident) return;
    const lines = attackerTurn(watch.incident);
    lines.forEach(write);
    if (lines.some((l) => l.kind === 'alert')) sound('alert');
    // 次に見るべき機器を選んでおく
    const last = watch.incident.last?.host;
    if (watch.practice && last) watch.selected = last;
    render();
    if (watch.incident.over) conclude(watch);
  }

  /** 本番では、こちらが考えている間も進んでくる */
  function schedule(watch: Watch): void {
    attack = window.setTimeout(() => {
      if (screen.name !== 'incident' || screen.watch !== watch || !watch.incident) return;
      // 別のタブを見ている間や、画面を重ねて開いている間は止める
      if (!document.hidden && !el('modal').innerHTML) advance(watch);
      if (!watch.incident.over) schedule(watch);
    }, TEMPO[settings.tempo]);
  }

  function startWatch(watch: Watch): void {
    if (!player) return;
    const chapter = watch.story === null ? null : CHAPTERS[watch.story];
    const strength = levelOf(player.xp) >= 4 ? 3 : 2;
    const tools = chapter?.tools ?? (Object.fromEntries(Object.keys(player.tools).map((t) => [t, t === 'stealth' ? 1 : strength])) as Player['tools']);
    const incident = startIncident(chapter?.defense ?? player.defense, tools, chapter?.seed ?? Math.floor(Math.random() * 1e9));
    watch.incident = incident;
    watch.showAdvice = watch.practice && settings.hints === 'on';
    el('log').innerHTML = '';
    write({ kind: 'alert', text: `SIEM: ${incident.battle.world.company}(${incident.battle.world.kind})の境界で不審な通信を検知。インシデント対応を開始してください。` });
    write({ kind: 'info', text: 'ボタンでも、コマンド(help で一覧)でも対応できます。' });
    if (watch.practice) advance(watch);
    else schedule(watch);
  }

  /** 練習の1手: 少し間を置いて相手が動く */
  function practiceTurn(watch: Watch): void {
    watch.cooling = true;
    render();
    attack = window.setTimeout(() => {
      watch.cooling = false;
      if (screen.name === 'incident' && screen.watch === watch) advance(watch);
    }, PRACTICE_PAUSE);
  }

  function counter(id: ResponseId, host: HostId): void {
    if (screen.name !== 'incident' || !screen.watch.incident || screen.watch.cooling) return;
    const watch = screen.watch;
    const incident = screen.watch.incident;
    write({ kind: 'cmd' as const, text: `$ ${id}${id === 'block' ? '' : ` ${host}`}` });
    const { error, lines } = respond(incident, id, host);
    if (error) return toast(error);
    lines.forEach(write);
    sound('ok');
    if (incident.over) {
      render();
      return conclude(watch);
    }
    if (watch.practice) return practiceTurn(watch);
    watch.cooling = true;
    render();
    window.setTimeout(() => {
      watch.cooling = false;
      if (screen.name === 'incident' && screen.watch === watch) render();
    }, RESPONSE_COOLDOWN);
  }

  function conclude(watch: Watch): void {
    const incident = watch.incident;
    const grade = incident?.over;
    if (!incident || !grade) return;
    window.clearTimeout(attack);
    sound(grade === 'S' || grade === 'A' ? 'win' : 'alert');
    const index = watch.story;
    if (index !== null) {
      const chapter = CHAPTERS[index];
      if (chapter.grades?.includes(grade)) return clearChapter(index, { grade }, defend.reportHtml(incident));
      return modal(story.failHtml(chapter, index, `評価は${grade}でした。点滅している機器を調べ、先輩の助言どおりに入口をふさいでから駆除しましょう。${defend.reportHtml(incident)}`));
    }
    void run(async () => {
      const before = player?.coins ?? 0;
      const result = await backend.command({ type: 'incident', grade });
      player = result.player;
      modal(defend.incidentResultHtml(incident, grade, result.error || `報酬: 資金 +${result.player.coins - before} と経験値`));
    });
  }

  function clearChapter(index: number, proof: { actions?: Action[]; grade?: Grade }, extra = ''): void {
    void run(async () => {
      const before = player?.coins ?? 0;
      const result = await backend.command({ type: 'story', chapter: index, ...proof });
      player = result.player;
      const gain = result.player.coins - before;
      sound('win');
      modal(story.clearHtml(CHAPTERS[index], index, `${result.error || `報酬: 資金 +${gain} と経験値`}${extra}`));
    });
  }

  function startChapter(index: number): void {
    const chapter = CHAPTERS[index];
    modal('');
    if (chapter.kind === 'defend') {
      const watch: Watch = { ...newWatch(), practice: Boolean(chapter.practice), story: index };
      show({ name: 'incident', watch });
      startWatch(watch);
    } else {
      show({ name: 'raid', fight: { battle: createBattle(chapter.defense, chapter.tools, chapter.seed), raid: null, actions: [], selected: 'web', finished: false, lesson: null, story: index } });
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
    show({ name: 'raid', fight: { battle: createBattle(emptyDefense(), tools, TUTORIAL_SEED), raid: null, actions: [], selected: 'mail', finished: false, lesson: 0, story: null } });
    write({ kind: 'info', text: '研修用の練習環境に接続しました。失敗しても何も失いません。' });
  }

  function finish(fight: Fight): void {
    if (fight.finished) return;
    fight.finished = true;
    render();
    const index = fight.story;
    if (index === null) return void send(fight);
    const chapter = CHAPTERS[index];
    if (storyClears(chapter, fight.actions)) return clearChapter(index, { actions: fight.actions });
    sound('fail');
    modal(story.failHtml(chapter, index, fight.battle.trace >= 100 ? '追跡されて接続が切れました。失敗する操作は追跡が大きく進みます。先に脆弱性診断を。' : 'まず偽メールか公開機器の弱点で中に入り、権限昇格と認証情報の収集で奥へ進みましょう。'));
  }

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
    modal(got ? ui.resultHtml(got) : ui.retryHtml());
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

  /** 端末に打たれた文字を、操作に直す */
  function typed(text: string): void {
    const [verb = '', target = '', number = ''] = text.trim().toLowerCase().split(/\s+/);
    if (screen.name === 'incident' && screen.watch.incident) {
      if (verb === 'help') return write({ kind: 'info', text: `コマンド: ${RESPONSE_IDS.map((r) => `${r}(${RESPONSES[r].name})`).join(' / ')}  例) inspect db` });
      const host = (target || screen.watch.selected) as HostId;
      if (!RESPONSE_IDS.includes(verb as ResponseId) || !(host in HOSTS)) return write({ kind: 'fail', text: `${verb}: コマンドが見つかりません。help で一覧を表示します。` });
      return counter(verb as ResponseId, host);
    }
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
    if (s.name === 'raid' && s.fight.lesson === null && !s.fight.finished && s.fight.actions.length && name === 'home') return disconnect();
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
        counter(response as ResponseId, host as HostId);
        return;
      }
      case 'incident-wait': if (s.name === 'incident' && !s.watch.cooling) practiceTurn(s.watch); return;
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
      case 'incident-start': if (s.name === 'incident') { s.watch.practice = id === 'practice'; startWatch(s.watch); render(); } return;
      case 'respond': if (s.name === 'incident') counter(id as ResponseId, s.watch.selected); return;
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
          show({ name: 'raid', fight: { battle: createBattle(raid.target.defense, raid.tools, raid.seed, raid), raid, actions: [], selected: 'web', finished: false, lesson: null, story: null } });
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
    typed(text);
  });

  // 数字キーで機器や選択肢を選び、Enter か Space で図の機器を押せるようにする
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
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
