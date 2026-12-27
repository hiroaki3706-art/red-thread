// 緊急対応の進行: 攻撃者の手番、対応の実行、終了の判定。画面の部品は app.ts から受け取る。
import { HOSTS, type HostId, type ToolId } from '../game/content';
import { RESPONSES, RESPONSE_IDS, attackerTurn, respond, startIncident, type Grade, type Incident, type LogLine, type ResponseId } from '../game/incident';
import { levelOf } from '../game/progress';
import { CHAPTERS } from '../game/story';
import type { Player } from '../game/rules';
import type { Backend } from '../net/backend';
import * as defend from './defend';
import type { Settings } from './settings';
import type { play } from './sound';
import * as story from './story';

const TEMPO: Record<Settings['tempo'], number> = { slow: 11_000, normal: 8000, fast: 5500 };
const RESPONSE_COOLDOWN = 2500;
/** 練習では、自分の手の少し後に相手が動く */
const PRACTICE_PAUSE = 900;

export interface Watch { incident: Incident | null; selected: HostId; cooling: boolean; practice: boolean; story: number | null; showAdvice: boolean }
export const newWatch = (): Watch => ({ incident: null, selected: 'pc', cooling: false, practice: true, story: null, showAdvice: false });

export interface WatchHost {
  backend: Backend;
  player(): Player | null;
  setPlayer(player: Player): void;
  settings(): Settings;
  isCurrent(watch: Watch): boolean;
  /** 別の画面を重ねて開いているか */
  paused(): boolean;
  render(): void;
  clearLog(): void;
  write(line: LogLine | { kind: 'cmd'; text: string }): void;
  sound(name: Parameters<typeof play>[0]): void;
  modal(html: string): void;
  toast(text: string): void;
  run(task: () => Promise<void>): Promise<void>;
  clearChapter(index: number, proof: { grade: Grade }, extra: string): void;
}

export function watchController(app: WatchHost) {
  let attack = 0;
  const stop = () => window.clearTimeout(attack);

  function conclude(watch: Watch): void {
    const incident = watch.incident;
    const grade = incident?.over;
    if (!incident || !grade) return;
    stop();
    app.sound(grade === 'S' || grade === 'A' ? 'win' : 'alert');
    const index = watch.story;
    if (index !== null) {
      const chapter = CHAPTERS[index];
      if (chapter.grades?.includes(grade)) return app.clearChapter(index, { grade }, defend.reportHtml(incident));
      return app.modal(story.failHtml(chapter, index, `評価は${grade}でした。点滅している機器を調べ、先輩の助言どおりに入口をふさいでから駆除しましょう。隔離した機器は、直したら回線を戻します。${defend.reportHtml(incident)}`));
    }
    void app.run(async () => {
      const before = app.player()?.coins ?? 0;
      const result = await app.backend.command({ type: 'incident', grade });
      app.setPlayer(result.player);
      app.modal(defend.incidentResultHtml(incident, grade, result.error || `報酬: 資金 +${result.player.coins - before} と経験値`));
    });
  }

  /** 攻撃者が1手進み、終わっていれば結果を出す */
  function advance(watch: Watch): void {
    if (!watch.incident) return;
    const lines = attackerTurn(watch.incident);
    lines.forEach((l) => app.write(l));
    if (lines.some((l) => l.kind === 'alert')) app.sound('alert');
    // 次に見るべき機器を選んでおく
    const last = watch.incident.last?.host;
    if (watch.practice && last) watch.selected = last;
    app.render();
    if (watch.incident.over) conclude(watch);
  }

  /** 本番では、こちらが考えている間も進んでくる */
  function schedule(watch: Watch): void {
    attack = window.setTimeout(() => {
      if (!app.isCurrent(watch) || !watch.incident) return;
      // 別のタブを見ている間や、画面を重ねて開いている間は止める
      if (!document.hidden && !app.paused()) advance(watch);
      if (!watch.incident.over) schedule(watch);
    }, TEMPO[app.settings().tempo]);
  }

  function start(watch: Watch): void {
    const player = app.player();
    if (!player) return;
    const chapter = watch.story === null ? null : CHAPTERS[watch.story];
    const strength = levelOf(player.xp) >= 4 ? 3 : 2;
    const tools = chapter?.tools ?? (Object.fromEntries(Object.keys(player.tools).map((t) => [t, t === 'stealth' ? 1 : strength])) as Record<ToolId, number>);
    const incident = startIncident(chapter?.defense ?? player.defense, tools, chapter?.seed ?? Math.floor(Math.random() * 1e9));
    watch.incident = incident;
    watch.showAdvice = watch.practice && app.settings().hints === 'on';
    app.clearLog();
    app.write({ kind: 'alert', text: `SIEM: ${incident.battle.world.company}(${incident.battle.world.kind})の境界で不審な通信を検知。インシデント対応を開始してください。` });
    app.write({ kind: 'info', text: 'ボタンでも、コマンド(help で一覧)でも対応できます。' });
    if (watch.practice) advance(watch);
    else schedule(watch);
  }

  /** 練習の1手: 少し間を置いて相手が動く */
  function practiceTurn(watch: Watch): void {
    watch.cooling = true;
    app.render();
    attack = window.setTimeout(() => {
      watch.cooling = false;
      if (app.isCurrent(watch)) advance(watch);
    }, PRACTICE_PAUSE);
  }

  function counter(watch: Watch, id: ResponseId, host: HostId): void {
    const incident = watch.incident;
    if (!incident || watch.cooling) return;
    app.write({ kind: 'cmd', text: `$ ${id}${id === 'block' ? '' : ` ${host}`}` });
    const { error, lines } = respond(incident, id, host);
    if (error) return app.toast(error);
    lines.forEach((l) => app.write(l));
    app.sound('ok');
    if (incident.over) {
      app.render();
      return conclude(watch);
    }
    if (watch.practice) return practiceTurn(watch);
    watch.cooling = true;
    app.render();
    window.setTimeout(() => {
      watch.cooling = false;
      if (app.isCurrent(watch)) app.render();
    }, RESPONSE_COOLDOWN);
  }

  /** 端末に打たれた文字を、対応に直す */
  function typed(watch: Watch, verb: string, target: string): void {
    if (verb === 'help') return app.write({ kind: 'info', text: `コマンド: ${RESPONSE_IDS.map((r) => `${r}(${RESPONSES[r].name})`).join(' / ')}  例) inspect db` });
    const host = (target || watch.selected) as HostId;
    if (!RESPONSE_IDS.includes(verb as ResponseId) || !(host in HOSTS)) return app.write({ kind: 'fail', text: `${verb}: コマンドが見つかりません。help で一覧を表示します。` });
    counter(watch, verb as ResponseId, host);
  }

  return { start, stop, counter, practiceTurn, typed };
}
