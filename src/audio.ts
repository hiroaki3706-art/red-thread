const MUTE_KEY = 'redthread-mute';

let muted = localStorage.getItem(MUTE_KEY) === '1';
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  vol = 0.06,
  endFreq?: number,
  delay = 0,
): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  }
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  return muted;
}

export const sfx = {
  pin(): void {
    playTone(900, 0.045, 'triangle', 0.07, 320);
  },
  stretch(): void {
    playTone(440, 0.03, 'sine', 0.03, 520);
  },
  contradiction(): void {
    playTone(130, 0.25, 'sawtooth', 0.08, 95);
    playTone(260, 0.22, 'triangle', 0.08, 195, 0.04);
    playTone(520, 0.35, 'sine', 0.07, 390, 0.08);
  },
  snap(): void {
    playTone(220, 0.14, 'sawtooth', 0.06, 110);
    playTone(185, 0.16, 'square', 0.04, 85, 0.04);
  },
  reveal(): void {
    playTone(523.25, 0.12, 'sine', 0.05);
    playTone(659.25, 0.16, 'sine', 0.05, undefined, 0.07);
  },
  solve(): void {
    playTone(440, 0.15, 'triangle', 0.07);
    playTone(554.37, 0.15, 'triangle', 0.07, undefined, 0.1);
    playTone(659.25, 0.28, 'triangle', 0.08, undefined, 0.2);
  },
  fail(): void {
    playTone(196, 0.22, 'sawtooth', 0.06, 146);
    playTone(146, 0.35, 'sawtooth', 0.06, 98, 0.18);
  },
  note(): void {
    playTone(620, 0.05, 'triangle', 0.04, 780);
  },
  achievement(): void {
    playTone(587.33, 0.11, 'triangle', 0.07);
    playTone(739.99, 0.11, 'triangle', 0.07, undefined, 0.09);
    playTone(880, 0.24, 'triangle', 0.08, undefined, 0.18);
  },
};
