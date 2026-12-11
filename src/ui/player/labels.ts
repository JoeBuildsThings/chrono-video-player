import type { AspectRatioMode, DecoderMode } from '../../core/types';
import { MINUS } from '../../engine/gesture.math';

export const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
export const SPEED_STEP = 0.05;

/** "1X", "1.5X", "1.25X". */
export function speedLabel(speed: number): string {
  return `${Number(speed.toFixed(2))}X`;
}

export const ASPECT_LABEL: Record<AspectRatioMode, string> = {
  FIT: 'Fit',
  FILL: 'Fill',
  STRETCH: 'Stretch',
  '16:9': '16:9',
  '4:3': '4:3',
};

/** Forced display ratio for the fixed aspect modes. */
export const ASPECT_RATIO_VALUE: Partial<Record<AspectRatioMode, number>> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
};

export const DECODER_INFO: Record<DecoderMode, { title: string; detail: string }> = {
  'HW+': { title: 'HW+', detail: 'Hardware decode and render. Smoothest, least battery.' },
  HW: { title: 'HW', detail: 'Hardware decode, software render. Try it if HW+ shows glitches.' },
  SW: { title: 'SW', detail: 'Software decode. Plays almost anything, uses more battery.' },
};

/** Signed milliseconds with a real minus sign, e.g. "+150 ms" or "−50 ms". */
export function signedMs(ms: number): string {
  if (ms === 0) return '0 ms';
  return `${ms > 0 ? '+' : MINUS}${Math.abs(ms)} ms`;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}
