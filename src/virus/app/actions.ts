// ボタン操作の振り分け。
import { sfx, toggleMute } from '../../audio';
import { buy } from '../base/profile';
import { type DefenseId, type Side } from '../heist/engine';
import { customError, newApp, newCustom, newItem } from '../maker/custom';
import { isDeviceAction, makeCode, type DeviceAction, type MatchKind } from '../online/match';
import { dailyText, share } from '../share';
import { firstOf, type Reached, type Tab, type View } from '../views';
import { randomSeed, reached } from './progress';
import { ctx, updateProfile } from './state';
import { saveDraft, removeFromDraft } from './draft';
import { chapterView, dailyView, customView, sharedView, show } from './factory';
import { render } from './render';
import { leave, goHome } from './connection';
import { startHeist, startLesson, heistAct } from './heist';
import { request, toggle } from './play';
import { startMatch, openRoom } from './online';

function shareDaily(view: View): void {
  const { daily, state, hintsShown } = view;
  if (!daily) return;
  const text = dailyText({
    number: daily.number, par: daily.par, fails: daily.fails, streak: daily.streak, peeked: daily.peeked,
    turns: state.turns, reboots: state.reboots, hints: hintsShown,
  });
  void share(text).then((message) => {
    daily.shared = message;
    render();
  });
}

function copyWork(code: string): void {
  const url = `${location.origin}${location.pathname}#s=${code}`;
  const done = (text: string) => {
    if (ctx.screen.name === 'game' && ctx.screen.view.maker) ctx.screen.view.maker.shared = text;
    if (ctx.screen.name === 'maker') ctx.screen.notice = text;
    render();
  };
  navigator.clipboard.writeText(url).then(() => done('URLをコピーしました。友だちに送ってください。'), () => {
    window.prompt('コピーできませんでした。下のURLを選んでコピーしてください', url);
    done('');
  });
}

/** どの画面からでも使う移動。処理した場合は true */
function navigate(name: string, id: string): boolean {
  switch (name) {
    case 'home': goHome(); return true;
    case 'daily': leave(); show(dailyView()); return true;
    case 'practice': leave(); show(dailyView(randomSeed())); return true;
    case 'story': {
      const mode = id as keyof Reached;
      show(chapterView(firstOf(mode) + reached[mode]));
      return true;
    }
    case 'jump': show(chapterView(Number(id))); return true;
    case 'lobby': ctx.screen = { name: 'lobby', lobby: { kind: id as MatchKind, step: 'choose', code: '', error: '', points: ctx.profile.trophies } }; return true;
    case 'base': leave(); ctx.screen = { name: 'base' }; return true;
    case 'maker': leave(); ctx.screen = { name: 'maker', notice: '' }; return true;
    case 'cpu': leave(); startHeist(id as Side, true, true); return true;
    case 'ed-add': {
      if (id === 'items') ctx.draft.items.push(newItem(ctx.draft.items.length + 1));
      else if (id === 'apps') ctx.draft.apps.push(newApp(ctx.draft.apps.length + 1));
      else ctx.draft.notes.push({ name: `メモ${ctx.draft.notes.length + 1}.txt`, text: '' });
      saveDraft();
      return true;
    }
    case 'ed-remove': removeFromDraft(id); return true;
    case 'ed-reset':
      if (window.confirm('下書きを消して、最初から作りますか？')) {
        ctx.draft = newCustom(randomSeed());
        saveDraft();
      }
      return true;
    case 'ed-test': {
      const error = customError(ctx.draft);
      if (error) ctx.screen = { name: 'maker', notice: error };
      else show(customView(structuredClone(ctx.draft), true));
      return true;
    }
    case 'buy': updateProfile(buy(ctx.profile, id as DefenseId)); return true;
    case 'tutorial': startLesson(id as Side); return true;
    case 'play-work': {
      const shared = sharedView(id);
      if (shared) show(shared);
      return true;
    }
    case 'copy-work': copyWork(id); return true;
    case 'host':
      if (ctx.screen.name === 'lobby') void openRoom(ctx.screen.lobby.kind, makeCode(Math.random), true);
      return true;
    case 'copy-code':
      void navigator.clipboard.writeText(id).catch(() => window.prompt('この合言葉を相手に伝えてください', id));
      return true;
    case 'mute': toggleMute(); return true;
    default: return false;
  }
}

export function act(name: string, id: string): void {
  if (navigate(name, id)) return;
  if (ctx.screen.name === 'heist') return heistAct(ctx.screen.heist, name, id);
  if (ctx.screen.name !== 'game') return;
  const view = ctx.screen.view;
  if (isDeviceAction(name)) return request(view, name, id);
  switch (name) {
    case 'tab':
      view.tab = id as Tab;
      view.windows = [...view.windows.filter((w) => w !== id), id];
      return;
    case 'open':
      view.selected = id;
      view.windows = [...view.windows.filter((w) => w !== 'props'), 'props'];
      return;
    case 'close-win': view.windows = view.windows.filter((w) => w !== id); return;
    case 'check': view.checked.add(id); return;
    case 'mark':
      toggle(view.marks, id);
      if (view.online?.kind === 'coop') ctx.link?.send({ t: 'mark', id });
      return;
    case 'hidden': view.showHidden = !view.showHidden; return;
    case 'hint': view.hintsShown++; return;
    case 'peek':
      if (view.daily) view.daily.peeked = true;
      return;
    case 'begin':
      view.overlay = null;
      sfx.whisper();
      return;
    case 'again': {
      const { online } = view;
      if (!online?.host || online.error) return;
      // 協力では担当を入れ替える
      return startMatch(online.kind, online.role);
    }
    case 'share': return shareDaily(view);
    case 'close': view.overlay = null; return;
  }
}

/** 一覧に出ないプロセスは PID を指定して操作する */
export function operatePid(view: View, pid: number, op: DeviceAction): void {
  const proc = view.stage.procs.find((p) => p.pid === pid);
  if (!proc || view.state.procs[proc.id] === 'stopped') {
    view.message = 'その PID のプロセスはありません。通信モニタの番号を確かめてください。';
    sfx.error();
    return;
  }
  request(view, op, proc.id);
}
