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
  carHorn: (pattern: 'short' | 'double' = 'short', pitchShift = 1.0) => {
    const ctx = ensureAudio();
    if (!ctx) return;

    const triggerBlast = (startOffset: number, duration: number, peakVol: number) => {
      const t0 = ctx.currentTime + startOffset;
      const tEnd = t0 + duration;

      // Dual-shell automotive Fiamm-style horn (major third + slight organic detune)
      const oscLow = ctx.createOscillator();
      const oscHigh = ctx.createOscillator();
      const oscBody = ctx.createOscillator();
      oscLow.type = 'sawtooth';
      oscHigh.type = 'sawtooth';
      oscBody.type = 'triangle';

      oscLow.frequency.setValueAtTime(398 * pitchShift, t0);
      oscHigh.frequency.setValueAtTime(498 * pitchShift, t0);
      oscBody.frequency.setValueAtTime(199 * pitchShift, t0);

      // Slight natural voltage sag at end of honk
      oscLow.frequency.linearRampToValueAtTime(393 * pitchShift, tEnd);
      oscHigh.frequency.linearRampToValueAtTime(492 * pitchShift, tEnd);

      // Warm resonant horn grille filter so it sounds metallic/real, not raw 8-bit buzz
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1450, t0);
      lp.Q.setValueAtTime(2.1, t0);

      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.setValueAtTime(860, t0);
      peak.Q.setValueAtTime(1.6, t0);
      peak.gain.setValueAtTime(5.5, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peakVol, t0 + 0.014);
      gain.gain.setValueAtTime(peakVol * 0.92, Math.max(t0 + 0.02, tEnd - 0.045));
      gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      oscLow.connect(lp);
      oscHigh.connect(lp);
      oscBody.connect(lp);
      lp.connect(peak);
      peak.connect(gain);
      gain.connect(ctx.destination);

      oscLow.start(t0);
      oscHigh.start(t0);
      oscBody.start(t0);
      oscLow.stop(tEnd + 0.01);
      oscHigh.stop(tEnd + 0.01);
      oscBody.stop(tEnd + 0.01);
    };

    if (pattern === 'double') {
      triggerBlast(0, 0.15, 0.09);
      triggerBlast(0.22, 0.38, 0.105);
    } else {
      triggerBlast(0, 0.26, 0.095);
    }
  },
  pcBoot: () => {
    playTone(523, 0.09, 'sine', 0.06);
    setTimeout(() => playTone(659, 0.09, 'sine', 0.06), 70);
    setTimeout(() => playTone(784, 0.14, 'sine', 0.07), 140);
  },
  error: () => playTone(220, 0.18, 'sawtooth', 0.065, 130),
};
