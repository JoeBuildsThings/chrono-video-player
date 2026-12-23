/**
 * Resume bookkeeping for every time the libVLC media is (re)created: a new video or a
 * decoder switch. (Rotation and the mini player keep the same native view, so they do
 * not recreate the media.)
 *
 * Pure functions only, so the event sequence can be checked outside React Native.
 *
 * Event order from @lunarr/vlc-player (Android VLCPlayerView.kt):
 *   source prop -> setSource -> createPlayer -> releasePlayer(old: stopProgress, stop,
 *   release) -> new LibVLC + MediaPlayer with our media options (including
 *   :start-time) -> player.play() -> emit onLoadStart (sync) -> libVLC Opening ->
 *   emit onLoad -> Playing -> onPlaying, then onProgress every progressUpdateInterval ms.
 * Progress events the old media emitted before release are already queued ahead of the
 * new media's onLoad, so onLoad (the Opening event, which only a fresh media emits) is
 * the boundary: progress seen before it belongs to the old media and is dropped.
 * If the player is paused when the source changes, play() is not called, so no Opening
 * arrives until the user presses play; progress stays frozen at the target until then.
 */

export type ResumePhase = 'idle' | 'awaitingNewMedia' | 'awaitingPosition';

export interface TrackChoice {
  /** libVLC audio track id, null to leave the media default. */
  audioId: number | null;
  /** libVLC subtitle track id (-1 off), null to leave the media default. */
  subtitleId: number | null;
}

export interface ResumeState {
  /** Identity of the media the state belongs to (video and decoder). */
  key: string;
  phase: ResumePhase;
  /** Position the new media must reach, fixed when the reload begins. */
  targetMs: number;
  generation: number;
  /** Progress events away from the target since the new media opened. */
  missEvents: number;
  reseeks: number;
  /** Tracks to select again once the new media lists its tracks. */
  carryTracks: TrackChoice | null;
}

export const RESUME_TOLERANCE_MS = 3000;
export const RESEEK_AFTER_MISSES = 4;
export const MAX_RESEEKS = 2;
export const MIN_RESUME_MS = 1000;
export const END_GUARD_MS = 5000;

export function initialResumeState(): ResumeState {
  return { key: '', phase: 'idle', targetMs: 0, generation: 0, missEvents: 0, reseeks: 0, carryTracks: null };
}

/** Position to resume from: a reload still in flight keeps its own target. */
export function resumeTarget(state: ResumeState, livePositionMs: number): number {
  return state.phase === 'idle' ? Math.max(0, livePositionMs) : state.targetMs;
}

/**
 * Target for a reload. Same video (decoder switch): the live position, or the target of
 * a reload still in flight. Different video: the position the store was given for it
 * (the saved resume point, or 0 from the queue).
 */
export function reloadTarget(state: ResumeState, sameVideo: boolean, storePositionMs: number): number {
  return sameVideo ? resumeTarget(state, storePositionMs) : Math.max(0, storePositionMs);
}

export function isResumable(targetMs: number, durationMs: number): boolean {
  return targetMs > MIN_RESUME_MS && (durationMs <= 0 || targetMs < durationMs - END_GUARD_MS);
}

/** Call before the source changes. Freezes the target and starts ignoring progress. */
export function beginReload(
  state: ResumeState,
  key: string,
  targetMs: number,
  carryTracks: TrackChoice | null
): ResumeState {
  return {
    key,
    phase: 'awaitingNewMedia',
    targetMs: Math.max(0, Math.round(targetMs)),
    generation: state.generation + 1,
    missEvents: 0,
    reseeks: 0,
    carryTracks,
  };
}

/** libVLC media option that makes the new media start at the target. */
export function startTimeOption(targetMs: number): string | null {
  return targetMs > MIN_RESUME_MS ? `:start-time=${(targetMs / 1000).toFixed(3)}` : null;
}

/** onLoad (libVLC Opening) from the new media. */
export function onMediaOpened(state: ResumeState, durationMs: number): ResumeState {
  if (state.phase !== 'awaitingNewMedia') return state;
  if (!isResumable(state.targetMs, durationMs)) {
    return { ...state, phase: 'idle' };
  }
  return { ...state, phase: 'awaitingPosition', missEvents: 0 };
}

/**
 * Decides whether a progress event may update the store position.
 * `seekToMs` asks the caller to seek again when the start option did not take.
 */
export function onMediaProgress(
  state: ResumeState,
  positionMs: number,
  durationMs: number
): { state: ResumeState; accept: boolean; seekToMs: number | null } {
  if (state.phase === 'idle') return { state, accept: true, seekToMs: null };
  if (state.phase === 'awaitingNewMedia') return { state, accept: false, seekToMs: null };

  if (!isResumable(state.targetMs, durationMs) || Math.abs(positionMs - state.targetMs) <= RESUME_TOLERANCE_MS) {
    return { state: { ...state, phase: 'idle' }, accept: true, seekToMs: null };
  }

  const missEvents = state.missEvents + 1;
  if (missEvents >= RESEEK_AFTER_MISSES) {
    if (state.reseeks < MAX_RESEEKS) {
      return { state: { ...state, missEvents: 0, reseeks: state.reseeks + 1 }, accept: false, seekToMs: state.targetMs };
    }
    // The media will not move there (not seekable). Give up and follow it.
    return { state: { ...state, phase: 'idle' }, accept: true, seekToMs: null };
  }
  return { state: { ...state, missEvents }, accept: false, seekToMs: null };
}

/**
 * The user moved the position on purpose; their choice wins over a pending resume.
 * Before the new media opens there is nothing to seek yet, so the target moves instead
 * (the progress check then reseeks if the start option pointed elsewhere).
 * `seekNow` tells the caller whether to send the seek to the player.
 */
export function onUserSeek(state: ResumeState, targetMs: number): { state: ResumeState; seekNow: boolean } {
  if (state.phase === 'awaitingNewMedia') {
    return { state: { ...state, targetMs: Math.max(0, Math.round(targetMs)), missEvents: 0, reseeks: 0 }, seekNow: false };
  }
  if (state.phase === 'awaitingPosition') return { state: { ...state, phase: 'idle' }, seekNow: true };
  return { state, seekNow: true };
}

/** Takes the pending track choice, leaving none behind, once the new media has tracks. */
export function takeCarryTracks(
  state: ResumeState,
  hasTracks: boolean
): { state: ResumeState; carry: TrackChoice | null } {
  if (!state.carryTracks || !hasTracks) return { state, carry: null };
  return { state: { ...state, carryTracks: null }, carry: state.carryTracks };
}
