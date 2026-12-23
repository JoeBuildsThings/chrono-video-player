import { create } from 'zustand';
import {
  MediaAccessLevel,
  MediaPermissionState,
  PermissionStatusType,
  PlaybackHistoryRecord,
  SortField,
  SortOrder,
  StreamEntry,
  VideoFolder,
  VideoItem,
} from '../core/types';
import { ScannerService } from '../services/scanner.service';
import { StorageService } from '../services/storage.service';
import { normalizeError } from '../core/errors/safeError';

interface LibraryState {
  permissionStatus: PermissionStatusType;
  /** 'limited' means Android 14+ partial access: only the videos the user picked are visible. */
  accessLevel: MediaAccessLevel;
  isLoading: boolean;
  /** The real message of the last permission or scan failure, shown on screen with Retry. */
  error: string | null;
  folders: VideoFolder[];
  allVideos: VideoItem[];
  selectedFolderId: string | null;
  searchQuery: string;
  sortField: SortField;
  sortOrder: SortOrder;
  viewMode: 'folders' | 'all' | 'streams';
  historyMap: Record<string, PlaybackHistoryRecord>;
  recentStreams: StreamEntry[];

  initializeLibrary: () => Promise<void>;
  requestMediaPermission: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  /** Re-reads the permission and rescans after the app returns to the foreground. */
  syncWithSystem: (mediaChanged: boolean) => Promise<void>;
  /** Limited access only: opens the system picker to add videos, then rescans. */
  chooseMoreVideos: () => Promise<void>;
  /** Retries whatever failed: the permission check, or the scan when access is granted. */
  retry: () => Promise<void>;
  selectFolder: (folderId: string | null) => void;
  setSearchQuery: (query: string) => void;
  setSorting: (field: SortField, order: SortOrder) => void;
  setViewMode: (mode: 'folders' | 'all' | 'streams') => void;
  recordPlaybackProgress: (record: PlaybackHistoryRecord) => Promise<void>;
  addStreamToHistory: (entry: StreamEntry) => Promise<void>;
  clearHistory: () => Promise<void>;
}

type SetState = (partial: Partial<LibraryState>) => void;

// Single flight scan: a scan requested while one runs is queued once, never run in parallel.
let scanInFlight: Promise<void> | null = null;
let rescanQueued = false;

// True while a system permission dialog or picker is open. Opening one sends the app to the
// background on Android, so the foreground sync must not race the flow that opened it.
let permissionFlowActive = false;

function runScan(set: SetState): Promise<void> {
  if (scanInFlight) {
    rescanQueued = true;
    return scanInFlight;
  }
  scanInFlight = (async () => {
    do {
      rescanQueued = false;
      set({ isLoading: true, error: null });
      try {
        const [scan, historyMap] = await Promise.all([
          ScannerService.scanAllVideos(),
          StorageService.getHistoryMap(),
        ]);
        set({ folders: scan.folders, allVideos: scan.allVideos, historyMap, isLoading: false });
      } catch (err) {
        set({ isLoading: false, error: normalizeError(err, 'Could not read your videos.') });
      }
    } while (rescanQueued);
  })().finally(() => {
    scanInFlight = null;
  });
  return scanInFlight;
}

/** Applies a permission result. Clears the library when access is gone. */
function applyPermission(set: SetState, perm: MediaPermissionState): void {
  if (perm.status === 'granted') {
    set({ permissionStatus: perm.status, accessLevel: perm.accessLevel });
  } else {
    set({ permissionStatus: perm.status, accessLevel: perm.accessLevel, folders: [], allVideos: [] });
  }
}

async function withPermissionFlow<T>(flow: () => Promise<T>): Promise<T> {
  permissionFlowActive = true;
  try {
    return await flow();
  } finally {
    permissionFlowActive = false;
  }
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  permissionStatus: 'undetermined',
  accessLevel: 'none',
  isLoading: false,
  error: null,
  folders: [],
  allVideos: [],
  selectedFolderId: null,
  searchQuery: '',
  sortField: 'date',
  sortOrder: 'desc',
  viewMode: 'folders',
  historyMap: {},
  recentStreams: [],

  initializeLibrary: async () => {
    set({ isLoading: true, error: null });
    const [historyMap, recentStreams] = await Promise.all([
      StorageService.getHistoryMap(),
      StorageService.getRecentStreams(),
    ]);
    set({ historyMap, recentStreams });

    let perm: MediaPermissionState;
    try {
      perm = await ScannerService.checkPermission();
    } catch (err) {
      set({ isLoading: false, error: normalizeError(err, 'Could not check video access.') });
      return;
    }
    applyPermission(set, perm);
    if (perm.status === 'granted') {
      await runScan(set);
    } else {
      set({ isLoading: false });
    }
  },

  requestMediaPermission: async () => {
    set({ isLoading: true, error: null });
    let perm: MediaPermissionState;
    try {
      perm = await withPermissionFlow(() => ScannerService.requestPermission());
    } catch (err) {
      set({ isLoading: false, error: normalizeError(err, 'Could not ask for video access.') });
      return;
    }
    applyPermission(set, perm);
    if (perm.status === 'granted') {
      await runScan(set);
    } else {
      set({ isLoading: false });
    }
  },

  refreshLibrary: async () => {
    if (get().permissionStatus !== 'granted') return;
    await runScan(set);
  },

  syncWithSystem: async (mediaChanged) => {
    if (permissionFlowActive) return;
    const before = get();
    let perm: MediaPermissionState;
    try {
      perm = await ScannerService.checkPermission();
    } catch (err) {
      set({ error: normalizeError(err, 'Could not check video access.') });
      return;
    }
    const accessChanged =
      perm.status !== before.permissionStatus || perm.accessLevel !== before.accessLevel;
    applyPermission(set, perm);
    // The check worked, so an earlier permission error is stale. A scan error is retried below.
    set({ error: null });
    if (perm.status !== 'granted') return;
    // In limited mode the user can change the selection in system settings without the access
    // level changing, so always rescan then. A failed earlier scan is retried as well.
    if (accessChanged || mediaChanged || perm.accessLevel === 'limited' || before.error) {
      await runScan(set);
    }
  },

  chooseMoreVideos: async () => {
    let perm: MediaPermissionState;
    try {
      perm = await withPermissionFlow(async () => {
        await ScannerService.chooseMoreVideos();
        return ScannerService.checkPermission();
      });
    } catch (err) {
      set({ error: normalizeError(err, 'Could not open the video picker.') });
      return;
    }
    applyPermission(set, perm);
    if (perm.status === 'granted') await runScan(set);
  },

  retry: async () => {
    if (get().permissionStatus === 'granted') {
      await runScan(set);
    } else {
      await get().initializeLibrary();
    }
  },

  selectFolder: (folderId) => set({ selectedFolderId: folderId }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSorting: (sortField, sortOrder) => set({ sortField, sortOrder }),
  setViewMode: (viewMode) => set({ viewMode, selectedFolderId: null }),

  recordPlaybackProgress: async (record) => {
    await StorageService.saveProgress(record);
    const updated = await StorageService.getHistoryMap();
    set({ historyMap: updated });
  },

  clearHistory: async () => {
    await StorageService.clearAllHistory();
    await StorageService.clearRecentStreams();
    set({ historyMap: {}, recentStreams: [] });
  },

  addStreamToHistory: async (entry) => {
    const updated = await StorageService.addRecentStream(entry);
    set({ recentStreams: updated });
  },
}));
