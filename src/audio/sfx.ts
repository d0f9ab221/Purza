let audioCtx: AudioContext | null = null;
let mutedState = false;

export function isAudioMuted(): boolean {
  return mutedState;
}

export function setAudioMuted(next: boolean): void {
  mutedState = next;
}

export function ensureAudio(): AudioContext | null {
  if (mutedState) return null;
  if (!audioCtx && typeof window !== 'undefined') {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  vol = 0.08,
  slideTo: number | null = null
): void {
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur);
}

export const SFX = {
  beep: () => playTone(1450, 0.07, 'square', 0.045),
  cash: () => {
    playTone(980, 0.09, 'triangle', 0.085);
    setTimeout(() => playTone(1320, 0.16, 'triangle', 0.085), 70);
  },
  pickup: () => playTone(220, 0.1, 'sine', 0.08, 340),
  place: () => playTone(320, 0.11, 'triangle', 0.08, 180),
  horn: () => {
    playTone(540, 0.12, 'sawtooth', 0.055);
    setTimeout(() => playTone(680, 0.18, 'sawtooth', 0.055), 140);
  },
  pcBoot: () => {
    playTone(523, 0.09, 'sine', 0.06);
    setTimeout(() => playTone(659, 0.09, 'sine', 0.06), 70);
    setTimeout(() => playTone(784, 0.14, 'sine', 0.07), 140);
  },
  error: () => playTone(220, 0.18, 'sawtooth', 0.065, 130),
};
