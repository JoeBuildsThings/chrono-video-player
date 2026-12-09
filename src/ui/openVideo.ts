import * as DocumentPicker from 'expo-document-picker';
import { VideoItem } from '../core/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { SUBTITLE_PX, useSettingsStore } from '../store/useSettingsStore';

/** Opens a video with the user's defaults applied and resume position honoured. */
export function openWithDefaults(video: VideoItem, queue: VideoItem[] = [video]) {
  const settings = useSettingsStore.getState();
  const saved = useLibraryStore.getState().historyMap[video.id];
  const resumeMs =
    settings.resumePosition && saved && saved.lastPositionMs < saved.durationMs - 5000 ? saved.lastPositionMs : 0;

  const player = usePlayerStore.getState();
  player.setDecoderMode(settings.defaultDecoder);
  player.setBackgroundAudio(settings.backgroundAudio);
  player.openVideo(video, queue, resumeMs);
  player.setPlaybackSpeed(settings.defaultSpeed);
  player.setSubtitleFontSize(SUBTITLE_PX[settings.subtitleSize]);
}

/** Lets the user open any video file through the system picker. */
export async function pickAndOpenFile() {
  try {
    const res = await DocumentPicker.getDocumentAsync({ type: ['video/*'], copyToCacheDirectory: false });
    if (res.canceled || !res.assets?.length) return;
    const f = res.assets[0];
    const item: VideoItem = {
      id: `ext_${f.uri}`,
      filename: f.name,
      title: f.name.replace(/\.[^/.]+$/, ''),
      uri: f.uri,
      duration: 0,
      width: 0,
      height: 0,
      creationTime: Date.now(),
      modificationTime: Date.now(),
      albumId: 'external',
      folderName: 'Opened file',
    };
    openWithDefaults(item, [item]);
  } catch {
    return;
  }
}
