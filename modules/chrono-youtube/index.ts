import { requireOptionalNativeModule } from 'expo-modules-core';

export interface RawStream {
  url: string;
  height?: number;
  bitrate?: number;
  format?: string | null;
  codec?: string | null;
}

export interface RawYouTubeInfo {
  title: string;
  uploader: string;
  durationSec: number;
  thumbnail: string | null;
  isLive: boolean;
  hlsUrl: string | null;
  muxed: RawStream[];
  videoOnly: RawStream[];
  audio: RawStream[];
}

interface ChronoYoutubeNative {
  resolve(url: string): Promise<RawYouTubeInfo>;
}

/** Null when running somewhere the native module is not compiled in. */
export const ChronoYoutube = requireOptionalNativeModule<ChronoYoutubeNative>('ChronoYoutube');
