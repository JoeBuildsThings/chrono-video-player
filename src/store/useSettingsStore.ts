import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DecoderMode } from '../core/types';

const KEY = '@chrono_settings_v1';

export type SubtitleSize = 'S' | 'M' | 'L';
export const SUBTITLE_PX: Record<SubtitleSize, number> = { S: 15, M: 18, L: 23 };

interface SettingsValues {
  defaultSpeed: number;
  resumePosition: boolean;
  backgroundAudio: boolean;
  defaultDecoder: DecoderMode;
  subtitleSize: SubtitleSize;
}

interface SettingsState extends SettingsValues {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  update: (patch: Partial<SettingsValues>) => void;
}

const DEFAULTS: SettingsValues = {
  defaultSpeed: 1,
  resumePosition: true,
  backgroundAudio: false,
  defaultDecoder: 'HW+',
  subtitleSize: 'M',
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULTS,
  hydrated: false,
  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<SettingsValues>) : {};
      // Older builds stored 'AUTO'; map anything unknown to the new default.
      if (saved.defaultDecoder && !['HW+', 'HW', 'SW'].includes(saved.defaultDecoder)) {
        saved.defaultDecoder = 'HW+';
      }
      set({ ...DEFAULTS, ...saved, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  update: (patch) => {
    set(patch);
    const { defaultSpeed, resumePosition, backgroundAudio, defaultDecoder, subtitleSize } = { ...get(), ...patch };
    AsyncStorage.setItem(
      KEY,
      JSON.stringify({ defaultSpeed, resumePosition, backgroundAudio, defaultDecoder, subtitleSize })
    ).catch(() => undefined);
  },
}));
