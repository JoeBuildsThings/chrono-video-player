import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlaybackHistoryRecord, StreamEntry } from '../core/types';

const HISTORY_KEY = '@chrono_playback_history_v1';
const STREAM_RECENT_KEY = '@chrono_recent_streams_v1';

export const StorageService = {
  async getHistoryMap(): Promise<Record<string, PlaybackHistoryRecord>> {
    try {
      const raw = await AsyncStorage.getItem(HISTORY_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, PlaybackHistoryRecord>;
    } catch {
      return {};
    }
  },

  async saveProgress(record: PlaybackHistoryRecord): Promise<void> {
    try {
      const current = await this.getHistoryMap();
      current[record.videoId] = {
        ...record,
        updatedAt: Date.now(),
      };
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(current));
    } catch {
      return;
    }
  },

  async clearAllHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(HISTORY_KEY);
    } catch {
      return;
    }
  },

  async clearRecentStreams(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STREAM_RECENT_KEY);
    } catch {
      return;
    }
  },

  async getRecentStreams(): Promise<StreamEntry[]> {
    try {
      const raw = await AsyncStorage.getItem(STREAM_RECENT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as (string | StreamEntry)[];
      return parsed.map((e) =>
        typeof e === 'string' ? { url: e, title: e.split('/').pop() || e, kind: 'other' as const, at: 0 } : e
      );
    } catch {
      return [];
    }
  },

  async addRecentStream(entry: StreamEntry): Promise<StreamEntry[]> {
    try {
      const current = await this.getRecentStreams();
      const next = [entry, ...current.filter((e) => e.url !== entry.url)].slice(0, 20);
      await AsyncStorage.setItem(STREAM_RECENT_KEY, JSON.stringify(next));
      return next;
    } catch {
      return [];
    }
  },
};
