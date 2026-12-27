// 画面の切り替えと、ハッキングの進行。
import { ACTION_IDS, act, createBattle, isOver, simulate, type Action, type ActionId, type Battle, type Line } from '../game/battle';
import { HOSTS, HOST_IDS, type ControlId, type HostId, type RealHost, type ToolId } from '../game/content';
import type { Command, Outcome, Player, Target } from '../game/rules';
import type { Backend, DefenseRecord, Raid, Rank } from '../net/backend';
import { SAVE_KEY } from '../net/local';
import { ACCOUNT_KEY } from '../net/remote';
import { mapSvg } from './map';
import * as ui from './panels';
import { applySettings, loadSettings, saveSettings, type Settings } from './settings';
import { play } from './sound';

const HELP_KEY = 'ops-help-seen';
const LINE_DELAY: Record<Settings['speed'], number> = { slow: 420, normal: 170, instant: 0 };
const REPLAY_PAUSE = 700;

interface Fight { battle: Battle; raid: Raid; actions: Action[]; selected: HostId; finished: boolean }
interface Replay { battle: Battle; record: DefenseRecord; next: number; selected: HostId }
type Screen =
  | { name: 'home' } | { name: 'defense'; selected: HostId | '' } | { name: 'tools' } | { name: 'targets'; list: Target[] }
  | { name: 'raid'; fight: Fight } | { name: 'replay'; replay: Replay } | { name: 'logs'; list: DefenseRecord[] } | { name: 'ranking'; list: Rank[] };

export function startApp(root: HTMLElement, backend: Backend): void {
  root.innerHTML = `<header id="top"></header><main><section id="left"><div id="stage"></div>
      <div id="console"><div id="log" aria-live="polite"></div><form id="prompt"><span>$</span><input id="cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="コマンド入力" placeholder="scan web / help"></form></div></section>
      <aside id="panel"></aside></main>
    <div id="modal"></div><div id="toast" role="alert"></div>
    <div id="rotate"><p><b>横向きにしてください</b><br>このゲームは横画面向けです。パソコンでのプレイがおすすめです。</p><button type="button" data-act="portrait">縦のまま遊ぶ</button></div>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector(`#${id}`) as T;
  const input = el<HTMLInputElement>('cmd');
  let settings = loadSettings();
  let player: Player | null = null;
  let screen: Screen = { name: 'home' };
  let busy = false;
  let toastTimer = 0;
  let queue: Line[] = [];
  let printer = 0;
  applySettings(settings);

  const sound = (name: Parameters<typeof play>[0]) => play(name, settings.volume);
  const toast = (text: string) => {
    el('toast').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { el('toast').textContent = ''; }, 4000);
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

  function render(): void {
    el('top').innerHTML = ui.topHtml(player, backend.online);
    document.body.dataset.screen = screen.name;
    const panel = el('panel');
    const scroll = panel.scrollTop;
    if (!player) {
      panel.innerHTML = '<p>接続しています…</p>';
      return;
    }
    const s = screen;
    panel.innerHTML = s.name === 'home' ? ui.homeHtml(player, Date.now())
      : s.name === 'defense' ? ui.defenseHtml(player, s.selected)
        : s.name === 'tools' ? ui.toolsHtml(player)
          : s.name === 'targets' ? ui.targetsHtml(s.list)
            : s.name === 'logs' ? ui.logsHtml(s.list, backend.online)
              : s.name === 'ranking' ? ui.rankingHtml(s.list, backend.online)
                : s.name === 'replay' ? ui.replayHtml(s.replay.record, s.replay.battle, s.replay.next >= s.replay.record.actions.length && !queue.length)
                  : ui.raidHtml({ battle: s.fight.battle, selected: s.fight.selected, typing: Boolean(queue.length) || s.fight.finished, hints: settings.hints === 'on' });
    panel.scrollTop = scroll;
    const fight = s.name === 'raid' ? s.fight : s.name === 'replay' ? s.replay : null;
    el('stage').innerHTML = mapSvg({
      mode: fight ? 'raid' : 'own',
      defense: fight ? fight.battle.defense : player.defense,
      battle: fight?.battle ?? null,
      selected: fight ? fight.selected : s.name === 'defense' ? s.selected : '',
      active: fight ? fight.selected : '',
      attacking: s.name === 'raid',
    });
    el('prompt').hidden = s.name !== 'raid';
  }

  function show(next: Screen): void {
    stopPrinting();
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
        if (line.kind !== 'info') sound(line.kind === 'ok' ? 'ok' : line.kind === 'fail' ? 'fail' : line.kind === 'alert' ? 'alert' : 'key');
      }
      if (!queue.length) {
        printer = 0;
        done();
      } else if (LINE_DELAY[settings.speed]) printer = window.setTimeout(step, LINE_DELAY[settings.speed]);
      else step();
    };
    if (!printer) step();
  }

  function operate(action: Action): void {
    if (screen.name !== 'raid' || queue.length || screen.fight.finished) return;
    const fight = screen.fight;
    const { error, lines } = act(fight.battle, action);
    if (error) {
      write({ kind: 'fail', text: error });
      toast(error);
      return;
    }
    fight.actions.push(action);
    fight.selected = action.host;
    print(lines, () => {
      render();
      if (isOver(fight.battle) || fight.battle.taken.includes('db') && fight.battle.taken.includes('file')) finish(fight);
    });
    render();
  }

  function finish(fight: Fight): void {
    if (fight.finished) return;
    fight.finished = true;
    render();
    void send(fight);
  }

  async function send(fight: Fight): Promise<void> {
    let outcome: Outcome | null = null;
    await run(async () => {
      const result = await backend.finishRaid(fight.raid.id, fight.actions);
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
    const [verb = '', target = ''] = text.trim().toLowerCase().split(/\s+/);
    if (!verb || screen.name !== 'raid') return;
    if (verb === 'help') {
      write({ kind: 'info', text: `コマンド: ${ACTION_IDS.join(' ')} / exit` });
      write({ kind: 'info', text: `機器名: ${HOST_IDS.filter((h) => screen.name === 'raid' && (h !== 'decoy' || screen.fight.battle.defense.controls.honeypot)).join(' ')}  例) scan web` });
      return;
    }
    if (verb === 'exit') return disconnect();
    const host = (target || screen.fight.selected) as HostId;
    if (!ACTION_IDS.includes(verb as ActionId) || !(host in HOSTS)) return write({ kind: 'fail', text: `${text}: コマンドが見つかりません。help で一覧を表示します。` });
    operate({ type: verb as ActionId, host });
  }

  function disconnect(): void {
    if (screen.name !== 'raid') return;
    const fight = screen.fight;
    if (!fight.actions.length) return home();
    if (settings.confirm === 'on') modal(ui.confirmHtml('接続を切りますか？', '今の戦果で確定します。', 'disconnect-now', '切断する'));
    else finish(fight);
  }

  function home(): void {
    modal('');
    void run(async () => {
      player = await backend.me();
      show({ name: 'home' });
    });
  }

  const storageKey = () => (backend.online ? ACCOUNT_KEY : SAVE_KEY);

  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-act]');
    if (!button || (button as HTMLButtonElement).disabled || busy) return;
    const { act: name = '', id = '' } = button.dataset;
    const s = screen;
    sound('key');
    switch (name) {
      case 'portrait': document.body.classList.add('allow-portrait'); return;
      case 'close': modal(''); localStorage.setItem(HELP_KEY, '1'); return;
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
      case 'home': home(); return;
      case 'defense': modal(''); show({ name: 'defense', selected: '' }); break;
      case 'unselect': if (s.name === 'defense') s.selected = ''; break;
      case 'tools': show({ name: 'tools' }); break;
      case 'host': {
        const host = id as HostId;
        if (s.name === 'raid') s.fight.selected = host;
        else if (s.name === 'home' || s.name === 'defense') {
          if (s.name === 'home') show({ name: 'defense', selected: host });
          else s.selected = host;
        } else return;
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
      case 'targets': void run(async () => { const list = await backend.targets(); modal(''); show({ name: 'targets', list }); }); return;
      case 'raid':
        void run(async () => {
          const raid = await backend.startRaid(id);
          show({ name: 'raid', fight: { battle: createBattle(raid.target.defense, raid.tools), raid, actions: [], selected: 'web', finished: false } });
          write({ kind: 'info', text: `対象: ${raid.target.name} の社内ネットワーク。help でコマンド一覧。` });
          if (window.matchMedia('(pointer: fine)').matches) window.setTimeout(() => input.focus(), 0);
        });
        return;
      case 'op': if (s.name === 'raid') operate({ type: id as ActionId, host: s.fight.selected }); return;
      case 'disconnect': disconnect(); return;
      case 'disconnect-now': modal(''); if (s.name === 'raid') finish(s.fight); return;
      case 'resend': modal(''); if (s.name === 'raid') void send(s.fight); return;
      case 'logs': void run(async () => { player = await backend.me(); show({ name: 'logs', list: await backend.defenses() }); }); return;
      case 'replay': {
        const record = s.name === 'logs' ? s.list.find((d) => d.id === id) : undefined;
        if (!record) return;
        const replay: Replay = { battle: simulate(record.defense, record.tools, []), record, next: 0, selected: 'web' };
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

  // 数字キーで機器を選び、Enter か Space で図の機器を押せるようにする
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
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

  if (!localStorage.getItem(HELP_KEY)) modal(ui.helpHtml());
  render();
  void run(async () => { player = await backend.me(); }).then(() => {
    if (!player) el('panel').innerHTML = '<p class="error">読み込めませんでした。通信状態を確かめてください。</p><button type="button" onclick="location.reload()">もう一度読み込む</button>';
  });
}
