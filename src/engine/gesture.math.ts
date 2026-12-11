export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatSignedDeltaMs(deltaMs: number): string {
  const sign = deltaMs >= 0 ? '+' : '\u2212';
  const absSeconds = Math.round(Math.abs(deltaMs) / 1000);
  const mins = Math.floor(absSeconds / 60);
  const secs = absSeconds % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${sign}${pad(mins)}:${pad(secs)}`;
}

export function calculateVerticalSwipeValue(
  initialValue: number,
  translationY: number,
  containerHeight: number,
  maxLimit = 1.0
): number {
  const sensitivity = 1.25;
  const delta = (-translationY / Math.max(containerHeight, 200)) * sensitivity * maxLimit;
  const raw = initialValue + delta;
  return Math.max(0, Math.min(maxLimit, Number(raw.toFixed(2))));
}

export function calculateHorizontalSeekTarget(
  initialPositionMs: number,
  translationX: number,
  containerWidth: number,
  durationMs: number
): { targetMs: number; deltaMs: number } {
  const fullSwipeSpanMs = Math.min(Math.max(durationMs * 0.35, 30000), 180000);
  const ratio = translationX / Math.max(containerWidth, 250);
  const deltaMs = Math.round(ratio * fullSwipeSpanMs);
  const targetMs = Math.max(0, Math.min(durationMs, initialPositionMs + deltaMs));
  return { targetMs, deltaMs: targetMs - initialPositionMs };
}

/** Typographic minus sign. Used instead of a hyphen for negative values in the UI. */
export const MINUS = '−';

/** Seek preview text such as "+00:15 [12:34]". */
export function formatSeekFeedback(deltaMs: number, targetMs: number): string {
  return `${formatSignedDeltaMs(deltaMs)} [${formatDurationMs(targetMs)}]`;
}

export type TapZone = 'left' | 'centre' | 'right';

/** Left and right zones each cover `sideFraction` of the width; the rest is the centre. */
export function tapZone(x: number, width: number, sideFraction = 0.35): TapZone {
  const w = Math.max(1, width);
  if (x < w * sideFraction) return 'left';
  if (x > w * (1 - sideFraction)) return 'right';
  return 'centre';
}

export interface TapState {
  /** Time of a single tap that may still become a double tap, 0 when none. */
  lastTapAt: number;
  lastZone: TapZone | null;
  /** Side of an active double tap seek streak, null when none. */
  streakZone: TapZone | null;
  streakUntil: number;
  /** Seek steps applied in the current streak. */
  streakSteps: number;
}

export const INITIAL_TAP_STATE: TapState = {
  lastTapAt: 0,
  lastZone: null,
  streakZone: null,
  streakUntil: 0,
  streakSteps: 0,
};

export type TapAction =
  | { type: 'pendingSingle' }
  | { type: 'seek'; deltaMs: number; totalMs: number; zone: TapZone }
  | { type: 'togglePlay' };

export interface TapOptions {
  doubleTapMs: number;
  streakMs: number;
  stepMs: number;
}

export const DEFAULT_TAP_OPTIONS: TapOptions = { doubleTapMs: 300, streakMs: 800, stepMs: 10000 };

/**
 * Double tap state machine. A double tap on the left or right zone seeks one step and
 * starts a streak; every further tap on the same side inside the streak window adds one
 * more step. A double tap in the centre toggles play. Anything else is a pending single
 * tap that the caller turns into a single tap action after `doubleTapMs` if no second
 * tap arrives (check that `state.lastTapAt` is unchanged).
 */
export function resolveTap(
  state: TapState,
  x: number,
  width: number,
  now: number,
  opts: TapOptions = DEFAULT_TAP_OPTIONS
): { state: TapState; action: TapAction } {
  const zone = tapZone(x, width);
  const sign = zone === 'left' ? -1 : 1;

  if (state.streakZone && state.streakZone === zone && now <= state.streakUntil) {
    const steps = state.streakSteps + 1;
    return {
      state: { lastTapAt: 0, lastZone: zone, streakZone: zone, streakUntil: now + opts.streakMs, streakSteps: steps },
      action: { type: 'seek', deltaMs: sign * opts.stepMs, totalMs: sign * opts.stepMs * steps, zone },
    };
  }

  if (state.lastTapAt > 0 && now - state.lastTapAt <= opts.doubleTapMs && state.lastZone === zone) {
    if (zone === 'centre') {
      return { state: { ...INITIAL_TAP_STATE }, action: { type: 'togglePlay' } };
    }
    return {
      state: { lastTapAt: 0, lastZone: zone, streakZone: zone, streakUntil: now + opts.streakMs, streakSteps: 1 },
      action: { type: 'seek', deltaMs: sign * opts.stepMs, totalMs: sign * opts.stepMs, zone },
    };
  }

  return {
    state: { lastTapAt: now, lastZone: zone, streakZone: null, streakUntil: 0, streakSteps: 0 },
    action: { type: 'pendingSingle' },
  };
}
