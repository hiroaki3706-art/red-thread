// 画面の切り替えと、戦闘の進行。
import { act as deploy, createBattle, isEdge, isOver, tick, TICKS_PER_SECOND, type Action, type Battle, type Unit } from '../game/battle';
import { ABILITIES, BUILDINGS, UNITS, UNIT_IDS, type AbilityId, type BuildingId, type UnitId } from '../game/content';
import { armySize, isFree, type Command, type Outcome, type Player, type Target } from '../game/rules';
import type { Backend, DefenseRecord, Rank, Raid } from '../net/backend';
import { battleHtml, defensesHtml, editHtml, helpHtml, homeHtml, labHtml, rankingHtml, resultHtml, retryHtml, scoreHtml, targetsHtml, topHtml, esc } from './panels';
import { createRenderer } from './render';
import { sfx } from '../../audio';

const HELP_KEY = 'fortress-help-seen';

interface Fight {
  battle: Battle;
  /** 自分の攻撃なら raid、記録の再生なら record */
  raid: Raid | null;
  record: DefenseRecord | null;
  actions: Action[];
  next: number;
  selected: UnitId | AbilityId;
  started: boolean;
  done: boolean;
}

type Screen =
  | { name: 'home' } | { name: 'edit'; selected: number; placing: BuildingId | '' } | { name: 'lab' }
  | { name: 'targets'; list: Target[]; selected: string } | { name: 'battle'; fight: Fight }
  | { name: 'defenses'; list: DefenseRecord[] } | { name: 'ranking'; list: Rank[] };

export function startApp(root: HTMLElement, backend: Backend): void {
  root.innerHTML = `<header id="top"></header><main><div id="stage"><canvas aria-label="ネットワークの見取り図"></canvas></div><div id="panel"></div></main>
    <div id="modal"></div><div id="toast" role="alert"></div>`;
  const el = (id: string) => root.querySelector(`#${id}`) as HTMLElement;
  const canvas = root.querySelector('canvas') as HTMLCanvasElement;
  const view = createRenderer(canvas);
  let player: Player | null = null;
  let screen: Screen = { name: 'home' };
  let busy = false;
  let toastTimer = 0;
  /** 描画をなめらかにするための、1コマ前の位置 */
  let previous = new Map<number, [number, number]>();
  let clock = 0;
  let last = performance.now();

  const toast = (text: string) => {
    el('toast').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { el('toast').textContent = ''; }, 4000);
  };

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
    el('top').innerHTML = topHtml(player);
    document.body.dataset.screen = screen.name;
    const panel = el('panel');
    const scroll = panel.scrollTop;
    if (!player) {
      panel.innerHTML = '<p>読み込んでいます…</p><button type="button" data-act="reload">もう一度読み込む</button>';
      return;
    }
    const s = screen;
    panel.innerHTML = s.name === 'home' ? homeHtml(player, Date.now())
      : s.name === 'edit' ? editHtml(player, s.selected, s.placing)
        : s.name === 'lab' ? labHtml(player)
          : s.name === 'targets' ? targetsHtml(s.list, s.selected, player)
            : s.name === 'defenses' ? defensesHtml(s.list, backend.online)
              : s.name === 'ranking' ? rankingHtml(s.list, backend.online)
                : battleHtml({ battle: s.fight.battle, selected: s.fight.selected, started: s.fight.started, replay: Boolean(s.fight.record),
                  title: s.fight.record ? `${s.fight.record.attacker} の攻撃` : `${s.fight.raid?.target.name} に侵入中`, coach: coach(s.fight) });
    panel.scrollTop = scroll;
  }

  /** 最初の数戦だけ、やることを1行で示す */
  function coach(f: Fight): string {
    if (!player || player.trophies > 30 || f.record) return '';
    if (!f.started) return '下の攻撃ツールを選んで、光っている外周のマスをタップ！';
    if (f.battle.units.some((u) => u.type === 'trojan') || f.battle.army.trojan === 0) return f.battle.abilities.zeroday ? '防御が固い所には「ゼロデイ攻撃」を使ってみよう' : '';
    return '打たれ強い「トロイの木馬」を先に送ると、後ろが生き残りやすい';
  }

  const show = (next: Screen) => {
    screen = next;
    view.reset();
    el('panel').scrollTop = 0;
  };

  const command = (c: Command) => run(async () => {
    const result = await backend.command(c);
    player = result.player;
    if (result.error) toast(result.error);
    else sfx.shield();
  });

  const findTargets = () => run(async () => {
    const list = await backend.targets();
    el('modal').innerHTML = '';
    show({ name: 'targets', list, selected: list[0]?.id ?? '' });
  });

  const startRaid = (id: string) => run(async () => {
    const raid = await backend.startRaid(id);
    previous = new Map();
    const first = UNIT_IDS.find((u) => raid.army[u] > 0) ?? 'worm';
    show({ name: 'battle', fight: { battle: createBattle(raid.target.base, raid.levels, raid.army), raid, record: null, actions: [], next: 0, selected: first, started: false, done: false } });
  });

  function replay(record: DefenseRecord): void {
    previous = new Map();
    show({ name: 'battle', fight: { battle: createBattle(record.base, record.levels, record.army), raid: null, record, actions: record.actions, next: 0, selected: 'worm', started: true, done: false } });
  }

  /** 残った攻撃を最後まで進めて、結果を送る（サーバーの計算と同じ手順） */
  function finish(f: Fight): void {
    if (f.done || !f.raid) return;
    f.done = true;
    void send(f, f.raid);
  }

  async function send(f: Fight, raid: Raid): Promise<void> {
    let sent = false;
    await run(async () => {
      const result = await backend.finishRaid(raid.id, f.actions);
      player = result.player;
      sent = true;
      showResult(result.outcome);
    });
    if (!sent) el('modal').innerHTML = retryHtml();
  }

  function showResult(outcome: Outcome): void {
    if (outcome.result.stars) sfx.morning();
    else sfx.bsod();
    el('modal').innerHTML = resultHtml(outcome);
  }

  /** 戦闘を1コマ進める */
  function advanceFight(f: Fight): void {
    const b = f.battle;
    if (f.done || !f.started) return;
    while (f.record && f.next < f.actions.length && f.actions[f.next].t <= b.tick) deploy(b, f.actions[f.next++]);
    const retired = f.record ? f.next >= f.actions.length && !b.units.length : isOver(b);
    if (retired || (f.record && isOver(b))) {
      if (f.record) f.done = true;
      else finish(f);
      return;
    }
    previous = new Map(b.units.map((u) => [u.id, [u.x, u.y]]));
    tick(b);
    view.emit(b.effects);
    if (b.effects.some((e) => e.kind === 'boom')) sfx.error();
    b.effects = [];
    const score = el('panel').querySelector('.score');
    if (score && b.tick % 2 === 0) score.innerHTML = scoreHtml(b);
  }

  function scene(): Parameters<typeof view.draw>[0] | null {
    if (!player) return null;
    const s = screen;
    if (s.name === 'battle') {
      const f = s.fight;
      return { battle: f.battle, attackerView: !f.record, selected: -1, range: null, highlight: f.record || !(f.selected in UNITS) ? null : isEdge };
    }
    const target = s.name === 'targets' ? s.list.find((t) => t.id === s.selected) : undefined;
    const base = target?.base ?? player.base;
    const battle = createBattle(base, player.levels, { worm: 0, trojan: 0, spyware: 0, ransom: 0, ddos: 0 });
    const chosen = s.name === 'edit' ? base.find((b) => b.id === s.selected) : undefined;
    const placing = s.name === 'edit' && (s.placing || chosen);
    const range = chosen ? BUILDINGS[chosen.type].range : undefined;
    return {
      battle, attackerView: Boolean(target), selected: chosen?.id ?? -1,
      highlight: placing ? (x, y) => isFree(base, x, y, chosen?.id) : null,
      range: chosen && range ? { x: chosen.x, y: chosen.y, r: range } : null,
    };
  }

  function frame(now: number): void {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (screen.name === 'battle') {
      clock += dt;
      while (clock >= 1 / TICKS_PER_SECOND) {
        clock -= 1 / TICKS_PER_SECOND;
        if (screen.name === 'battle') advanceFight(screen.fight);
      }
    }
    const current = scene();
    const blend = screen.name === 'battle' && !screen.fight.done ? clock * TICKS_PER_SECOND : 1;
    if (current) {
      view.draw(current, now / 1000, dt, (u: Unit) => {
        const from = previous.get(u.id);
        return from ? [from[0] + (u.x - from[0]) * blend, from[1] + (u.y - from[1]) * blend] : [u.x, u.y];
      });
    }
    requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const [x, y] = view.cellAt(event);
    const s = screen;
    if (!player || busy) return;
    if (s.name === 'battle') {
      const f = s.fight;
      if (f.record || f.done) return;
      const action: Action = f.selected in UNITS ? { t: f.battle.tick, unit: f.selected as UnitId, x, y } : { t: f.battle.tick, ability: f.selected as AbilityId, x, y };
      if ('ability' in action && !f.started) return toast('先に攻撃ツールを送り込んでください。');
      const error = deploy(f.battle, action);
      if (error) return toast(error);
      f.actions.push(action);
      f.started = true;
      view.emit(f.battle.effects);
      f.battle.effects = [];
      sfx.shield();
      if (f.selected in UNITS && !f.battle.army[f.selected as UnitId]) f.selected = UNIT_IDS.find((u) => f.battle.army[u] > 0) ?? f.selected;
      else if (!(f.selected in UNITS)) f.selected = UNIT_IDS.find((u) => f.battle.army[u] > 0) ?? f.selected;
      render();
    } else if (s.name === 'home') {
      const hit = player.base.find((b) => b.x === x && b.y === y);
      if (hit) { show({ name: 'edit', selected: hit.id, placing: '' }); render(); }
    } else if (s.name === 'edit') {
      const hit = player.base.find((b) => b.x === x && b.y === y);
      if (hit) { s.selected = hit.id; s.placing = ''; render(); }
      else if (s.placing) {
        const building = s.placing;
        s.placing = '';
        void command({ type: 'build', building, x, y });
      } else if (s.selected >= 0) void command({ type: 'move', id: s.selected, x, y });
    }
  });

  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!button || button.disabled || busy) return;
    const { act: name = '', id = '' } = button.dataset;
    const s = screen;
    switch (name) {
      case 'reload': location.reload(); return;
      case 'home': el('modal').innerHTML = ''; void run(async () => { player = await backend.me(); show({ name: 'home' }); }); return;
      case 'edit': show({ name: 'edit', selected: -1, placing: '' }); break;
      case 'deselect': if (s.name === 'edit') s.selected = -1; break;
      case 'place': if (s.name === 'edit') s.placing = s.placing === id ? '' : id as BuildingId; break;
      case 'upgrade': void command({ type: 'upgrade', id: Number(id) }); return;
      case 'lab': show({ name: 'lab' }); break;
      case 'research': void command({ type: 'research', unit: id as UnitId }); return;
      case 'army-more': void command({ type: 'army', unit: id as UnitId, delta: 1 }); return;
      case 'army-less': void command({ type: 'army', unit: id as UnitId, delta: -1 }); return;
      case 'collect': void command({ type: 'collect' }); return;
      case 'targets': if (player && !armySize(player.army)) toast('攻撃ツールを編成してから攻撃しましょう。'); void findTargets(); return;
      case 'preview': if (s.name === 'targets') s.selected = id; break;
      case 'raid': void startRaid(id); return;
      case 'pick': if (s.name === 'battle' && (id in UNITS || id in ABILITIES)) s.fight.selected = id as UnitId | AbilityId; break;
      case 'resend':
        if (s.name !== 'battle' || !s.fight.raid) return;
        el('modal').innerHTML = '';
        void send(s.fight, s.fight.raid);
        return;
      case 'retreat':
        if (s.name !== 'battle') return;
        if (!s.fight.started) { show({ name: 'home' }); break; }
        finish(s.fight);
        return;
      case 'defenses': void run(async () => { player = await backend.me(); show({ name: 'defenses', list: await backend.defenses() }); }); return;
      case 'replay': {
        const record = s.name === 'defenses' ? s.list.find((d) => d.id === id) : undefined;
        if (record) replay(record);
        break;
      }
      case 'ranking': void run(async () => show({ name: 'ranking', list: await backend.ranking() })); return;
      case 'help': el('modal').innerHTML = helpHtml(); return;
      case 'close-help': el('modal').innerHTML = ''; localStorage.setItem(HELP_KEY, '1'); return;
      default: return;
    }
    render();
  });

  // PC では数字キーで攻撃ツールと特殊攻撃を切り替えられる
  window.addEventListener('keydown', (event) => {
    if (screen.name !== 'battle' || screen.fight.record || !/^[1-9]$/.test(event.key)) return;
    const card = el('panel').querySelectorAll<HTMLButtonElement>('.deck button')[Number(event.key) - 1];
    card?.click();
  });

  if (!localStorage.getItem(HELP_KEY)) el('modal').innerHTML = helpHtml();
  render();
  void run(async () => { player = await backend.me(); }).then(() => {
    if (!player) el('panel').innerHTML = `<p class="error">${esc('読み込めませんでした。通信状態を確かめてください。')}</p><button type="button" data-act="reload">もう一度読み込む</button>`;
  });
  requestAnimationFrame(frame);
}
