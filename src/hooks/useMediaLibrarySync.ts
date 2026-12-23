import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { addListener } from 'expo-media-library';
import { useLibraryStore } from '../store/useLibraryStore';

/** Collapses bursts of media store changes (a copy of many files) into one rescan. */
const CHANGE_DEBOUNCE_MS = 1500;

/**
 * Keeps the video library in step with the system.
 *
 * When the app returns to the foreground the permission is checked again, because the user can
 * change it in system settings (Allow all, a new limited selection, or a revoke). The store then
 * rescans if the access level changed, access is limited, or the media store reported changes
 * while the app was away.
 *
 * While access is granted it also listens for media store changes. In the foreground a change
 * triggers a debounced rescan; in the background it is only remembered for the next foreground.
 */
export function useMediaLibrarySync(): void {
  const permissionStatus = useLibraryStore((s) => s.permissionStatus);
  const changedWhileAway = useRef(false);
  // RN 0.88 types currentState as string | null | undefined; treat unknown as active.
  const appState = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const previous = appState.current;
      appState.current = next;
      if (next !== 'active' || previous === 'active') return;
      const mediaChanged = changedWhileAway.current;
      changedWhileAway.current = false;
      void useLibraryStore.getState().syncWithSystem(mediaChanged);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // The native observer only runs while subscribed; subscribe only with access so it never
    // queries the media store without permission.
    if (permissionStatus !== 'granted') return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = addListener(() => {
      if (appState.current !== 'active') {
        changedWhileAway.current = true;
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void useLibraryStore.getState().refreshLibrary();
      }, CHANGE_DEBOUNCE_MS);
    });

    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [permissionStatus]);
}
