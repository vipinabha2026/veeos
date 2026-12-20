const SOUND_PREF_KEY = 'cadence_sound_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // ignore in restricted environments
  }
}

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(
      new CustomEvent('cadence-sound-pref', { detail: enabled })
    );
  } catch {
    // ignore
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine'
): void {
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.03);
}

/**
 * Distinct warm two-strike zen bell played when a Focus timer times out (00:00).
 */
export function playFocusTimeoutSound(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    // Strike 1: Deep calm interval (A4 + E5)
    playTone(ctx, 440.0, 0.0, 0.75, 0.14, 'sine');
    playTone(ctx, 659.25, 0.02, 0.7, 0.09, 'triangle');
    // Strike 2: Resonant upper bell resolution (A5 + C#6 + E6 shimmer)
    playTone(ctx, 880.0, 0.48, 1.15, 0.15, 'sine');
    playTone(ctx, 1108.73, 0.52, 1.1, 0.09, 'sine');
    playTone(ctx, 1318.51, 0.56, 1.25, 0.05, 'triangle');
  } catch {
    // ignore audio playback failures
  }
}

/**
 * Alias kept for backwards compatibility in Settings & tests.
 */
export function playSessionCompleteSound(force = false): void {
  playFocusTimeoutSound(force);
}

/**
 * Distinct bright rising lift sound played when extending the timer with +5m.
 */
export function playExtendTimeSound(): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    playTone(ctx, 523.25, 0.0, 0.14, 0.09, 'triangle');
    playTone(ctx, 659.25, 0.06, 0.16, 0.095, 'triangle');
    playTone(ctx, 880.0, 0.12, 0.24, 0.11, 'sine');
  } catch {
    // ignore
  }
}

/**
 * Crisp pleasant confirmation chime when completing a task.
 */
export function playTaskCompleteSound(): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    playTone(ctx, 587.33, 0.0, 0.18, 0.13, 'sine');
    playTone(ctx, 880.0, 0.07, 0.24, 0.14, 'triangle');
    playTone(ctx, 1174.66, 0.14, 0.34, 0.11, 'sine');
  } catch {
    // ignore
  }
}

/**
 * Subtle soft cue when starting a Focus session.
 */
export function playFocusStartSound(): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    playTone(ctx, 587.33, 0.0, 0.22, 0.075, 'sine');
    playTone(ctx, 880.0, 0.07, 0.26, 0.06, 'sine');
  } catch {
    // ignore
  }
}

/**
 * Distinct gentle descending marimba-like sound played when snoozing a task.
 */
export function playSnoozeSound(): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    // Descending warm minor third -> fifth tuck-away cadence (E4 -> C4 -> G3)
    playTone(ctx, 329.63, 0.0, 0.14, 0.085, 'triangle');
    playTone(ctx, 261.63, 0.075, 0.18, 0.08, 'triangle');
    playTone(ctx, 196.0, 0.15, 0.28, 0.07, 'sine');
  } catch {
    // ignore
  }
}
