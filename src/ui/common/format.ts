import { VideoItem } from '../../core/types';

export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export function minutesLeft(positionMs: number, durationMs: number): string {
  const mins = Math.max(0, Math.round((durationMs - positionMs) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min left` : `${mins} min left`;
}

export function resolutionLabel(v: VideoItem): string {
  const short = Math.min(v.width || 0, v.height || 0);
  if (short >= 2000) return '4K';
  if (short >= 1400) return '1440p';
  if (short >= 1000) return '1080p';
  if (short >= 700) return '720p';
  if (short >= 470) return '480p';
  return short > 0 ? `${short}p` : 'Video';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDate(ts: number): string {
  const d = new Date(ts);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** Readable name for a direct link. A stray % is legal in a pasted link but breaks decoding, so keep it as is. */
export function nameFromUrl(url: string): string {
  const last = url.split(/[?#]/)[0].split('/').pop() || hostOf(url);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
