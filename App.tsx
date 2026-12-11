import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useLibraryStore } from './src/store/useLibraryStore';
import { usePlayerStore } from './src/store/usePlayerStore';
import { useSettingsStore } from './src/store/useSettingsStore';
import { useMediaLibrarySync } from './src/hooks/useMediaLibrarySync';
import { VideoPlayerScreen } from './src/ui/player/VideoPlayerScreen';
import { PermissionGate } from './src/ui/library/PermissionGate';
import { LibraryTab } from './src/ui/library/LibraryTab';
import { FoldersTab } from './src/ui/library/FoldersTab';
import { StreamsTab } from './src/ui/streams/StreamsTab';
import { QueueTab } from './src/ui/queue/QueueTab';
import { SettingsTab } from './src/ui/settings/SettingsTab';
import { TabBar, TabId } from './src/ui/shell/TabBar';
import { pickAndOpenFile } from './src/ui/openVideo';
import { C } from './src/ui/tokens';

export default function App() {
  const initializeLibrary = useLibraryStore((s) => s.initializeLibrary);
  const requestMediaPermission = useLibraryStore((s) => s.requestMediaPermission);
  const permissionStatus = useLibraryStore((s) => s.permissionStatus);
  const hydrate = useSettingsStore((s) => s.hydrate);
  const activeVideo = usePlayerStore((s) => s.activeVideo);
  const isMinimized = usePlayerStore((s) => s.isMinimized);
  const [tab, setTab] = useState<TabId>('library');
  useMediaLibrarySync();

  useEffect(() => {
    void hydrate();
    void initializeLibrary();
  }, []);

  // Android back: leave inner tabs for Library before exiting.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeVideo && !isMinimized) {
        usePlayerStore.getState().minimizePlayer();
        return true;
      }
      if (tab !== 'library') {
        setTab('library');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab, activeVideo, isMinimized]);

  const playerFull = Boolean(activeVideo && !isMinimized);
  const needsPermission = permissionStatus !== 'granted' && (tab === 'library' || tab === 'folders');

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" hidden={playerFull} />
        <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
          <View style={styles.root}>
            {needsPermission ? (
              <PermissionGate
                status={permissionStatus}
                onRequestPermission={requestMediaPermission}
                onOpenNetworkStream={() => setTab('streams')}
                onPickExternalVideo={pickAndOpenFile}
              />
            ) : tab === 'library' ? (
              <LibraryTab />
            ) : tab === 'folders' ? (
              <FoldersTab />
            ) : tab === 'streams' ? (
              <StreamsTab />
            ) : tab === 'queue' ? (
              <QueueTab />
            ) : (
              <SettingsTab />
            )}
          </View>
        </SafeAreaView>
        {!playerFull && <TabBar tab={tab} onChange={setTab} />}
        {activeVideo && <VideoPlayerScreen />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ink },
});
