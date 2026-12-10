import { ChronoYoutube, RawStream, RawYouTubeInfo } from '../../modules/chrono-youtube';

const YT_PATTERN =
  /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com\/(watch\?|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)[\w\-?=&%.#/]+$/i;

export type Quality = 'auto' | 1080 | 720 | 480 | 360;

export interface YouTubeInfo extends RawYouTubeInfo {
  sourceUrl: string;
  qualities: number[];
}

export interface Playable {
  uri: string;
  extraMediaOptions: string[];
}

export function isYouTubeUrl(url: string): boolean {
  return YT_PATTERN.test(url.trim());
}

export async function resolveYouTube(url: string): Promise<YouTubeInfo> {
  if (!ChronoYoutube) throw new Error('YouTube support is not available in this build.');
  const raw = await ChronoYoutube.resolve(url.trim());
  const heights = new Set<number>();
  [...raw.videoOnly, ...raw.muxed].forEach((s) => s.height && heights.add(s.height));
  const qualities = [1080, 720, 480, 360].filter((q) => [...heights].some((h) => h === q));
  return { ...raw, sourceUrl: url.trim(), qualities };
}

/** Highest stream within the cap, preferring H.264 for hardware decoding on modest phones. */
function pick(list: RawStream[], maxHeight: number): RawStream | undefined {
  const fitting = list.filter((s) => (s.height ?? 0) <= maxHeight).sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
  if (!fitting.length) return undefined;
  // H.264 decodes in hardware on almost every phone; AV1 and VP9 often fall back to software.
  const isAvc = (s: RawStream) => (s.codec ?? '').startsWith('avc1');
  return fitting.find(isAvc) ?? fitting.find((s) => s.format === 'mp4') ?? fitting[0];
}

function bestAudio(list: RawStream[]): RawStream | undefined {
  const sorted = [...list].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  return sorted.find((s) => s.format === 'm4a') ?? sorted[0];
}

export function playableFor(info: YouTubeInfo, quality: Quality, audioOnly: boolean): Playable {
  const audio = bestAudio(info.audio);
  if (audioOnly) {
    if (audio) return { uri: audio.url, extraMediaOptions: [':no-video'] };
    throw new Error('No audio stream found.');
  }
  if (info.isLive && info.hlsUrl) return { uri: info.hlsUrl, extraMediaOptions: [] };

  const cap = quality === 'auto' ? 1080 : quality;
  const video = pick(info.videoOnly, cap);
  if (video && audio) {
    // Video only stream with the audio track attached as a libVLC slave.
    return { uri: video.url, extraMediaOptions: [`:input-slave=${audio.url}`] };
  }
  const muxed = pick(info.muxed, cap) ?? pick(info.muxed, 4320);
  if (muxed) return { uri: muxed.url, extraMediaOptions: [] };
  if (info.hlsUrl) return { uri: info.hlsUrl, extraMediaOptions: [] };
  throw new Error('No playable stream found.');
}
