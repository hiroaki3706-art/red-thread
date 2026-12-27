// 効果音はその場で合成する(音声ファイルは使わない)。
import type { Settings } from './settings';

const GAIN: Record<Settings['volume'], number> = { off: 0, low: 0.02, mid: 0.05, high: 0.11 };
const PATTERNS = {
  key: [[1400, 0.025]],
  chat: [[1180, 0.07], [1570, 0.11]],
  heart: [[120, 0.1], [90, 0.14]],
  ok: [[660, 0.08], [990, 0.12]],
  fail: [[180, 0.14], [130, 0.2]],
  alert: [[880, 0.12], [620, 0.12], [880, 0.12], [620, 0.2]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1046, 0.3]],
} as const;

let ctx: AudioContext | null = null;

export function play(name: keyof typeof PATTERNS, volume: Settings['volume']): void {
  if (volume === 'off') return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    let at = ctx.currentTime;
    for (const [freq, length] of PATTERNS[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = name === 'key' ? 'square' : 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(GAIN[volume], at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + length);
      at += length;
    }
  } catch (error) {
    console.warn('Sound is unavailable', error);
  }
}
