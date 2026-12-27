const MUTE_KEY = 'nightshift-mute';

let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  // 保存が使えない環境では音ありで始める
}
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

function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'square',
  vol = 0.05,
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
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch (error) {
    console.warn('Could not save mute setting', error);
  }
  return muted;
}

export const sfx = {
  boot(): void {
    tone(330, 0.14, 'triangle', 0.05);
    tone(440, 0.14, 'triangle', 0.05, undefined, 0.1);
    tone(660, 0.25, 'sine', 0.06, undefined, 0.2);
  },
  spawn(): void {
    tone(740, 0.06, 'square', 0.035);
    tone(587, 0.09, 'square', 0.035, undefined, 0.05);
  },
  shred(): void {
    tone(190, 0.14, 'sawtooth', 0.06, 70);
    tone(520, 0.1, 'triangle', 0.05, 780, 0.06);
  },
  kill(): void {
    tone(680, 0.09, 'sawtooth', 0.06, 160);
  },
  freeze(): void {
    tone(1046, 0.14, 'sine', 0.05, 523);
    tone(880, 0.18, 'sine', 0.05, 440, 0.07);
  },
  shield(): void {
    tone(260, 0.18, 'triangle', 0.06, 420);
  },
  error(): void {
    tone(140, 0.18, 'sawtooth', 0.08, 110);
    tone(105, 0.22, 'square', 0.06, 85, 0.05);
  },
  explode(): void {
    tone(160, 0.4, 'sawtooth', 0.12, 30);
    tone(90, 0.5, 'square', 0.09, 25, 0.03);
  },
  whoosh(): void {
    tone(220, 0.18, 'sine', 0.05, 900);
  },
  combo(count: number): void {
    // コンボが伸びるほど音が上がる（半音ずつ、2オクターブで頭打ち）
    tone(440 * Math.pow(2, Math.min(count, 24) / 12), 0.09, 'triangle', 0.05);
  },
  heartbeat(): void {
    tone(62, 0.12, 'sine', 0.16, 45);
    tone(55, 0.14, 'sine', 0.12, 40, 0.17);
  },
  whisper(): void {
    tone(180, 0.5, 'sine', 0.03, 120);
    tone(187, 0.5, 'sine', 0.03, 126);
  },
  morning(): void {
    tone(523.25, 0.14, 'triangle', 0.06);
    tone(659.25, 0.14, 'triangle', 0.06, undefined, 0.12);
    tone(783.99, 0.14, 'triangle', 0.06, undefined, 0.24);
    tone(1046.5, 0.35, 'sine', 0.07, undefined, 0.36);
  },
  bsod(): void {
    tone(110, 0.45, 'sawtooth', 0.08, 55);
  },
};
