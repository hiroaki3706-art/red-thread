// 協力・対戦の通信。
import { sfx } from '../../audio';
import { applyDefense, asDefense, play, sideOf } from '../heist/engine';
import { CHAT_MAX, otherRole, type MatchKind, type Message, type Role } from '../online/match';
import { connect } from '../online/peer';
import { type Lobby } from '../ui/home';
import { randomSeed } from './progress';
import { ctx } from './state';
import { coopView, show } from './factory';
import { render } from './render';
import { leave } from './connection';
import { startHeist, sendHeist, settleHeist } from './heist';
import { operate, request, liveEvent, toggle } from './play';

export function startMatch(kind: MatchKind, guestRole: Role | null): void {
  const seed = randomSeed();
  ctx.link?.send({ t: 'start', kind, seed, guestRole });
  show(coopView(true, seed, guestRole ? otherRole(guestRole) : null));
}

function receive(message: Message, host: boolean): void {
  if (message.t === 'start') {
    if (!host && message.kind === 'coop') show(coopView(false, message.seed, message.guestRole));
    return;
  }
  if (message.t === 'heist') {
    if (host) return;
    if (ctx.screen.name !== 'heist' || message.state.time < ctx.screen.heist.state.time) startHeist(message.guest, false, false);
    if (ctx.screen.name !== 'heist') return;
    ctx.screen.heist.state = message.state;
    ctx.screen.heist.side = message.guest;
    ctx.screen.heist.rivalPoints = message.points;
    if (message.state.time > 0) ctx.screen.heist.rivalReady = true;
    if (!message.state.winner) ctx.screen.heist.gain = '';
    settleHeist(ctx.screen.heist);
    return;
  }
  if (message.t === 'ready') {
    if (!host || ctx.screen.name !== 'heist') return;
    ctx.screen.heist.rivalReady = true;
    ctx.screen.heist.rivalPoints = message.points;
    if (ctx.screen.heist.side === 'attacker') ctx.screen.heist.state = applyDefense(ctx.screen.heist.state, asDefense(message.defense));
    sendHeist();
    return;
  }
  if (message.t === 'move') {
    // 相手は、相手の担当の操作しかできない
    if (host && ctx.screen.name === 'heist' && sideOf(message.move) !== ctx.screen.heist.side) {
      ctx.screen.heist.state = play(ctx.screen.heist.state, message.move).state;
      sendHeist();
    }
    return;
  }
  if (ctx.screen.name !== 'game') return;
  const view = ctx.screen.view;
  const online = view.online;
  if (!online) return;
  if (message.t === 'request') {
    // 操作できるのは操作担当だけ
    if (host && online.kind === 'coop' && online.role === 'analyst') request(view, message.name, message.id);
  } else if (message.t === 'apply') {
    if (!host && online.kind === 'coop') operate(view, message.name, message.id);
  } else if (message.t === 'live') {
    if (!host && online.kind === 'coop') liveEvent(view, { name: message.name, id: message.id });
  } else if (message.t === 'mark') toggle(view.marks, message.id);
  else if (message.t === 'chat') {
    online.chat.push({ mine: false, text: message.text.slice(0, CHAT_MAX) });
    sfx.shield();
  }
}

export async function openRoom(kind: MatchKind, code: string, host: boolean): Promise<void> {
  leave();
  const mine = ctx.session;
  const lobby: Lobby = { kind, step: host ? 'waiting' : 'joining', code, error: '', points: ctx.profile.trophies };
  ctx.screen = { name: 'lobby', lobby };
  render();
  const fail = (text: string) => {
    if (mine !== ctx.session) return;
    if (ctx.screen.name === 'game' && ctx.screen.view.online) ctx.screen.view.online.error = text;
    else if (ctx.screen.name === 'heist') ctx.screen.heist.lost = text;
    else ctx.screen = { name: 'lobby', lobby: { ...lobby, step: 'choose', error: text } };
    render();
  };
  try {
    const opened = await connect(code, host, {
      onOpen: () => {
        if (mine !== ctx.session) return;
        if (host) {
          if (kind === 'versus') startHeist('defender', false, true);
          else startMatch(kind, 'analyst');
        }
        render();
      },
      onMessage: (message) => {
        if (mine !== ctx.session) return;
        receive(message, host);
        render();
      },
      onError: fail,
    });
    if (mine !== ctx.session) return opened.close();
    ctx.link = opened;
  } catch (error) {
    console.warn('Could not start the connection', error);
    fail('通信の部品を読み込めませんでした。通信状態を確かめて、ページを再読み込みしてください。');
  }
}
