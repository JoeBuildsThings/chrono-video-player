export type PermissionStatusType = 'undetermined' | 'granted' | 'denied' | 'blocked';

/**
 * How much of the video library the app may read. 'limited' is Android 14+ (and iOS) partial
 * access, where the user picked specific videos. The media library reports granted: true for
 * limited access, so always branch on this, not on the status alone.
 */
export type MediaAccessLevel = 'all' | 'limited' | 'none';

export interface MediaPermissionState {
  status: PermissionStatusType;
  accessLevel: MediaAccessLevel;
}

/** HW+: hardware decode and GPU render. HW: hardware decode, software render. SW: software only. */
export type DecoderMode = 'HW+' | 'HW' | 'SW';

export type AspectRatioMode = 'FIT' | 'FILL' | 'STRETCH' | '16:9' | '4:3';

export type SortField = 'title' | 'date' | 'duration' | 'size';
export type SortOrder = 'asc' | 'desc';

export interface VideoItem {
  id: string;
  filename: string;
  title: string;
  uri: string;
  duration: number;
  width: number;
  height: number;
  creationTime: number;
  modificationTime: number;
  albumId: string;
  folderName: string;
  isNetworkStream?: boolean;
  /** Remote artwork, used for streams. */
  thumbnail?: string;
  /** Original link the user pasted, for history and re-resolving. */
  sourceUrl?: string;
  /** Extra libVLC media options, for example an :input-slave audio track. */
  extraMediaOptions?: string[];
  sizeBytes?: number;
}

export interface VideoFolder {
  id: string;
  name: string;
  videoCount: number;
  totalDuration: number;
  videos: VideoItem[];
  lastModified: number;
}

export interface SubtitleCue {
  id: number;
  startTimeMs: number;
  endTimeMs: number;
  text: string;
}

export interface SubtitleTrack {
  id: string;
  name: string;
  uri: string;
  format: 'srt' | 'vtt';
  cues: SubtitleCue[];
}

export interface PlaybackHistoryRecord {
  videoId: string;
  uri: string;
  title: string;
  lastPositionMs: number;
  durationMs: number;
  updatedAt: number;
  playbackSpeed: number;
  subtitleOffsetMs: number;
  audioOffsetMs: number;
}

export interface ABRepeatState {
  enabled: boolean;
  pointAMs: number | null;
  pointBMs: number | null;
}

export interface EqualizerBand {
  frequency: string;
  gainDb: number;
}

export interface EqualizerPreset {
  id: string;
  name: string;
  bands: number[];
}

export interface StreamEntry {
  url: string;
  title: string;
  kind: 'youtube' | 'hls' | 'file' | 'other';
  thumbnail?: string;
  at: number;
}
