/**
 * Reads the device video library with the expo-media-library SDK 58 class based API.
 *
 * The root exports getAssetsAsync and getAlbumsAsync are stubs in SDK 58 that throw at runtime
 * (node_modules/expo-media-library/src/legacyWarnings.ts), so this file only uses Query, Album and
 * the permission functions from the root import. Nothing here needs 'expo-media-library/legacy'.
 *
 * Errors are never converted into a permission status: they propagate to the store, which shows
 * the real message with a Retry button.
 */
import { Platform } from 'react-native';
import {
  Album,
  AssetField,
  MediaType,
  Query,
  getPermissionsAsync,
  presentPermissionsPicker,
  requestPermissionsAsync,
  type AssetMetadata,
  type GranularPermission,
  type PermissionResponse,
} from 'expo-media-library';
import { MediaPermissionState, VideoFolder, VideoItem } from '../core/types';

/** Ask for and check video only. Without this the library asks for photos and audio too. */
const VIDEO_ONLY: GranularPermission[] = ['video'];

/**
 * One metadata query per album runs at a time per slot. Each one is a single MediaStore cursor
 * read on the native side, so a few in parallel is enough and keeps memory low on 3 GB phones.
 */
const ALBUM_QUERY_CONCURRENCY = 4;

const FALLBACK_FOLDER_ID = 'folder_other';
const FALLBACK_FOLDER_NAME = 'Other videos';

function toPermissionState(perm: PermissionResponse): MediaPermissionState {
  if (perm.granted) {
    // The library reports granted: true for Android 14 partial access, with accessPrivileges
    // 'limited'. accessPrivileges is set on every Android response in 58.0.15
    // (android/.../next/permissions/MediaLibraryPermissionPromiseWrapper.kt).
    const accessLevel = perm.accessPrivileges === 'limited' ? 'limited' : 'all';
    return { status: 'granted', accessLevel };
  }
  if (perm.status === 'undetermined') return { status: 'undetermined', accessLevel: 'none' };
  if (!perm.canAskAgain) return { status: 'blocked', accessLevel: 'none' };
  return { status: 'denied', accessLevel: 'none' };
}

/** True where the system can show the "choose more videos" picker (Android 14+ and iOS). */
export function canChooseMoreVideos(): boolean {
  if (Platform.OS === 'ios') return true;
  return Platform.OS === 'android' && Number(Platform.Version) >= 34;
}

/**
 * On Android the asset id is a MediaStore content URI such as
 * content://media/external/video/media/1234. The trailing number is the MediaStore _ID, which is
 * exactly what the legacy API returned as asset.id, so watch history saved before this change
 * keeps matching. Other id shapes (iOS) are used as is.
 */
function stableVideoId(assetId: string): string {
  if (assetId.startsWith('content://')) {
    const match = /\/(\d+)$/.exec(assetId);
    if (match) return match[1];
  }
  return assetId;
}

function cleanVideoTitle(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[._]/g, ' ');
}

function videoQuery(): Query {
  return new Query().eq(AssetField.MEDIA_TYPE, MediaType.VIDEO);
}

async function mapWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

function toVideoItem(meta: AssetMetadata, folderId: string, folderName: string): VideoItem {
  const filename = meta.filename ?? 'Video';
  const modificationTime = meta.modificationTime ?? meta.creationTime ?? Date.now();
  return {
    id: stableVideoId(meta.id),
    filename,
    title: cleanVideoTitle(filename),
    // The content URI. The patched VLC player and expo-video-thumbnails both open content://
    // through the ContentResolver, and it works for partial (limited) access too. Resolving a
    // file path would need one native call per video (Asset.getUri).
    uri: meta.id,
    // In 58.0.15 metadata duration is already milliseconds on Android (raw MediaStore DURATION,
    // AssetMapper.kt mapDuration) and on iOS (AssetMapper.swift multiplies seconds by 1000).
    duration: meta.duration ?? 0,
    width: meta.width || 1920,
    height: meta.height || 1080,
    creationTime: meta.creationTime ?? modificationTime,
    modificationTime,
    albumId: folderId,
    folderName,
  };
}

export const ScannerService = {
  async checkPermission(): Promise<MediaPermissionState> {
    return toPermissionState(await getPermissionsAsync(false, VIDEO_ONLY));
  },

  async requestPermission(): Promise<MediaPermissionState> {
    return toPermissionState(await requestPermissionsAsync(false, VIDEO_ONLY));
  },

  /** Lets a user with limited access add videos to the selection. Android 14+ and iOS only. */
  async chooseMoreVideos(): Promise<void> {
    await presentPermissionsPicker(['video']);
  },

  /**
   * Lists every video the app can see, grouped by folder. There is no page or count limit.
   *
   * Native round trips: 2 + one per album, never one per video.
   * 1. Query.exeForMetadata over all videos, newest first: the authoritative list, in one call.
   * 2. Album.getAlbumsMetadata: album ids and titles, in one call.
   * 3. One Query.album(...).exeForMetadata per album, with bounded concurrency, to learn which
   *    album each video is in. AssetMetadata has no album field, and Asset.getAlbums would cost
   *    one call per video. On Android 13+ with video only access, every visible album holds
   *    videos, so these calls are not wasted.
   * A video that no album query returned goes to "Other videos" rather than being dropped.
   */
  async scanAllVideos(): Promise<{ folders: VideoFolder[]; allVideos: VideoItem[] }> {
    const [videos, albumRows] = await Promise.all([
      videoQuery()
        .orderBy({ key: AssetField.MODIFICATION_TIME, ascending: false })
        .exeForMetadata(),
      Album.getAlbumsMetadata(),
    ]);

    if (videos.length === 0) {
      return { folders: [], allVideos: [] };
    }

    // On Android getAlbumsMetadata returns one row per visible file, so dedupe by id.
    const albumTitles = new Map<string, string>();
    for (const row of albumRows) {
      if (!albumTitles.has(row.id)) albumTitles.set(row.id, row.title);
    }

    const albumIdByAssetId = new Map<string, string>();
    await mapWithConcurrency(Array.from(albumTitles.keys()), ALBUM_QUERY_CONCURRENCY, async (albumId) => {
      const inAlbum = await videoQuery().album(new Album(albumId)).exeForMetadata();
      for (const meta of inAlbum) albumIdByAssetId.set(meta.id, albumId);
    });

    const folderMap = new Map<string, VideoFolder>();
    const allVideos: VideoItem[] = [];

    for (const meta of videos) {
      const albumId = albumIdByAssetId.get(meta.id);
      const title = albumId ? albumTitles.get(albumId)?.trim() : undefined;
      const folderId = albumId ?? FALLBACK_FOLDER_ID;
      const folderName = title || FALLBACK_FOLDER_NAME;
      const videoItem = toVideoItem(meta, folderId, folderName);
      allVideos.push(videoItem);

      const existing = folderMap.get(folderId);
      if (existing) {
        existing.videos.push(videoItem);
        existing.videoCount += 1;
        existing.totalDuration += videoItem.duration;
        if (videoItem.modificationTime > existing.lastModified) {
          existing.lastModified = videoItem.modificationTime;
        }
      } else {
        folderMap.set(folderId, {
          id: folderId,
          name: folderName,
          videoCount: 1,
          totalDuration: videoItem.duration,
          videos: [videoItem],
          lastModified: videoItem.modificationTime,
        });
      }
    }

    const folders = Array.from(folderMap.values()).sort((a, b) => b.lastModified - a.lastModified);
    return { folders, allVideos };
  },
};
