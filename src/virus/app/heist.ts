// 情報の攻防戦の進行。
import { sfx } from '../../audio';
import { reward } from '../base/profile';
import { cpuMove } from '../heist/cpu';
import { points, rankDefense, rankName, rankOf } from '../heist/ranks';
import { advance as advanceLesson, startTutorial } from '../heist/tutorial';
import { NO_DEFENSE, applyDefense, createHeist, play, step, type Move, type Side } from '../heist/engine';
import { type HeistView } from '../ui/heist';
import { ctx, updateProfile } from './state';
import { render } from './render';
import { clearPopups } from './effects';
import { leave } from './connection';

const app = document.getElementById('app') as HTMLElement;

/** 攻防戦の報酬 [コイン, トロフィー] */
const PRIZES: Record<'cpu' | 'online', { win: number; lose: number }> = {
  cpu: { win: 60, lose: 10 },
  online: { win: 80, lose: 20 },
};

// ---- 情報の攻防戦 ----

export function startHeist(side: Side, cpu: boolean, host: boolean): void {
  clearPopups();
  // CPU戦の守りは、自分ならマイPC、相手ならランクの強さ。対人戦は、準備ができた時点で反映する
  const rank = rankOf(ctx.profile.trophies);
  const defense = !cpu ? NO_DEFENSE : side === 'defender' ? ctx.profile.levels : rankDefense(rank);
  // 対人戦の役の交代では、前の試合で分かった相手のランクを引き継ぐ
  const rivalPoints = cpu ? rank.min : ctx.screen.name === 'heist' ? ctx.screen.heist.rivalPoints : 0;
  ctx.screen = { name: 'heist', heist: { state: createHeist(defense), side, cpu, host, error: '', disguise: 0, gain: '', lost: '', ready: false, rivalReady: cpu, rivalPoints, lesson: null } };
  sendHeist();
  sfx.whisper();
}

export function startLesson(side: Side): void {
  leave();
  const { heist, lesson } = startTutorial(side);
  ctx.screen = { name: 'heist', heist: { state: heist, side, cpu: true, host: false, error: '', disguise: 0, gain: '', lost: '', ready: true, rivalReady: true, rivalPoints: 0, lesson } };
  sfx.whisper();
}

/** 練習では、できたことを確かめて次の段階へ */
function followLesson(h: HeistView): void {
  if (h.lesson === null) return;
  const next = advanceLesson(h.side, { heist: h.state, lesson: h.lesson });
  if (next.lesson !== h.lesson) sfx.shield();
  h.state = next.heist;
  h.lesson = next.lesson;
}

export const sendHeist = () => {
  if (ctx.screen.name !== 'heist' || ctx.screen.heist.cpu || !ctx.screen.heist.host) return;
  ctx.link?.send({ t: 'heist', state: ctx.screen.heist.state, guest: ctx.screen.heist.side === 'attacker' ? 'defender' : 'attacker', points: ctx.profile.trophies });
};

export function settleHeist(h: HeistView): void {
  const { winner } = h.state;
  if (!winner || h.gain) return;
  const prize = PRIZES[h.cpu ? 'cpu' : 'online'];
  const before = ctx.profile.trophies;
  const won = winner === h.side;
  updateProfile(reward(ctx.profile, won ? prize.win : prize.lose, points(won, before, h.rivalPoints)));
  const diff = ctx.profile.trophies - before;
  const changed = rankName(before) !== rankName(ctx.profile.trophies);
  h.gain = `🪙 +${won ? prize.win : prize.lose} ／ ランクポイント ${diff >= 0 ? '+' : ''}${diff}（${ctx.profile.trophies}）${changed ? ` ／ ${rankName(ctx.profile.trophies)}に${diff > 0 ? '昇格' : '降格'}` : ''}`;
  if (winner === h.side) sfx.morning();
  else sfx.bsod();
}

/** 人との対戦ではホストが状態を持つ。ゲストは操作を送るだけ */
function move(h: HeistView, m: Move): void {
  if (h.lost) return;
  if (!h.cpu && !h.host) {
    ctx.link?.send({ t: 'move', move: m });
    return;
  }
  const result = play(h.state, m);
  h.state = result.state;
  h.error = result.error;
  if (!result.error) sfx.shield();
  else sfx.error();
  followLesson(h);
  sendHeist();
}

export function heistTick(h: HeistView): void {
  if (h.state.winner || h.lost || (!h.cpu && !h.host) || !h.ready || !h.rivalReady) return;
  h.state = step(h.state);
  const rival: Side = h.side === 'attacker' ? 'defender' : 'attacker';
  const rank = rankOf(h.rivalPoints);
  if (h.cpu && h.lesson === null && h.state.time % rank.pace[rival] === 0) {
    const m = cpuMove(h.state, rival, rank, Math.random);
    if (m) h.state = play(h.state, m).state;
  }
  followLesson(h);
  settleHeist(h);
  sendHeist();
  render();
}

/** 攻防戦のボタンを、操作に変える */
export function heistAct(h: HeistView, name: string, id: string): void {
  if (name === 'h-jump') {
    app.querySelector(`[data-win="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const disguise = h.disguise;
  const moves: Record<string, Move> = {
    'h-phish': { type: 'phish', lure: Number(id), disguise }, 'h-brute': { type: 'brute', disguise },
    'h-scan': { type: 'scan' }, 'h-persist': { type: 'persist' }, 'h-rotate': { type: 'rotate' }, 'h-stop': { type: 'stop' },
    'h-fast': { type: 'steal', id, speed: 'fast' }, 'h-stealth': { type: 'steal', id, speed: 'stealth' },
    'h-trash': { type: 'trash', mail: Number(id) }, 'h-kill': { type: 'kill', pid: Number(id) }, 'h-unrun': { type: 'unrun', name: id },
    'h-block': { type: 'block', ip: id }, 'h-encrypt': { type: 'encrypt', id }, 'h-password': { type: 'password' },
    'h-antivirus': { type: 'antivirus' }, 'h-quarantine': { type: 'quarantine' }, 'h-network': { type: 'network' },
    'h-escalate': { type: 'escalate' }, 'h-account': { type: 'account' }, 'h-wipe': { type: 'wipe' }, 'h-keylog': { type: 'keylog' },
    'h-pack': { type: 'pack', id }, 'h-peek': { type: 'peek', id }, 'h-inspect': { type: 'inspect', target: id },
    'h-deluser': { type: 'deluser', name: id }, 'h-decoy': { type: 'decoy' },
  };
  if (name === 'h-ready') {
    h.ready = true;
    if (!h.cpu && !h.host) ctx.link?.send({ t: 'ready', defense: ctx.profile.levels, points: ctx.profile.trophies });
    else if (!h.cpu && h.side === 'defender') h.state = applyDefense(h.state, ctx.profile.levels);
    sendHeist();
  } else if (name === 'disguise') h.disguise = Number(id);
  else if (name === 'h-again') {
    if (h.cpu || h.host) startHeist(h.side === 'attacker' ? 'defender' : 'attacker', h.cpu, h.host);
  } else if (moves[name]) move(h, moves[name]);
}
