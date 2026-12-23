import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { VideoFolder } from '../../core/types';
import { C, T } from '../tokens';
import { Thumb } from '../common/Thumb';
import { ScreenHeader, pillStyles } from '../common/ScreenHeader';
import { clock, resolutionLabel } from '../common/format';
import { openWithDefaults } from '../openVideo';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';
import { LibraryLoading, LibraryNotices, LimitedAccessBanner } from './LibraryNotices';

function totalTime(f: VideoFolder): string {
  const mins = Math.round(f.totalDuration / 60000);
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
}

export const FoldersTab: React.FC = () => {
  const folders = useLibraryStore((s) => s.folders);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const error = useLibraryStore((s) => s.error);
  const enqueue = usePlayerStore((s) => s.enqueue);
  const [open, setOpen] = useState<VideoFolder | null>(null);

  if (open) {
    const current = folders.find((f) => f.id === open.id) ?? open;
    return (
      <FlatList
        data={current.videos}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}
        ListHeaderComponent={
          <View>
            <Pressable
              style={[pillStyles.iconBtn, { marginLeft: 20, marginTop: 16 }]}
              hitSlop={2}
              onPress={() => setOpen(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to folders"
            >
              <Ionicons name="arrow-back" size={20} color={C.fg} />
            </Pressable>
            <ScreenHeader title={current.name} subtitle={`${current.videoCount} videos · ${totalTime(current)}`} />
            <LibraryNotices />
          </View>
        }
        renderItem={({ item: v }) => (
          <View style={styles.row}>
            <Pressable
              style={styles.rowMain}
              onPress={() => openWithDefaults(v, current.videos)}
              accessibilityRole="button"
              accessibilityLabel={`Play ${v.title}`}
            >
              <Thumb uri={v.uri} style={styles.thumb} duration={clock(v.duration)} />
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={2}>
                  {v.title}
                </Text>
                <Text style={[T.meta, { marginTop: 4 }]}>{resolutionLabel(v)}</Text>
              </View>
            </Pressable>
            <Pressable
              style={styles.iconHit}
              hitSlop={2}
              onPress={() => enqueue(v)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${v.title} to queue`}
            >
              <Ionicons name="add-circle-outline" size={22} color={C.faint} />
            </Pressable>
          </View>
        )}
      />
    );
  }

  if (isLoading && folders.length === 0 && !error) {
    return (
      <View style={styles.fill}>
        <ScreenHeader title="Folders" />
        <LimitedAccessBanner />
        <LibraryLoading />
      </View>
    );
  }

  return (
    <FlatList
      data={folders}
      keyExtractor={(f) => f.id}
      contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}
      ListHeaderComponent={
        <View>
          <ScreenHeader title="Folders" subtitle={`${folders.length} folders`} />
          <LibraryNotices />
        </View>
      }
      ListEmptyComponent={
        // With an error and nothing listed, the error notice in the header is the whole state.
        error ? undefined : (
          <View style={styles.empty}>
            <Ionicons name="folder-open-outline" size={30} color={C.muted} />
            <Text style={[T.title, { marginTop: 14 }]}>No folders</Text>
          </View>
        )
      }
      renderItem={({ item: f }) => (
        <Pressable
          style={styles.folder}
          onPress={() => setOpen(f)}
          accessibilityRole="button"
          accessibilityLabel={`Open folder ${f.name}`}
        >
          <Thumb uri={f.videos[0]?.uri} style={styles.cover} radius={16} />
          <View style={{ flex: 1 }}>
            <Text style={styles.folderName} numberOfLines={1}>
              {f.name}
            </Text>
            <Text style={[T.meta, { marginTop: 4 }]}>
              {f.videoCount} videos · {totalTime(f)}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.faint} />
        </Pressable>
      )}
    />
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 16, marginHorizontal: 12, padding: 8, paddingRight: 16 },
  cover: { width: 88, aspectRatio: 1 },
  folderName: { color: C.fg, fontSize: 17, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 8 },
  thumb: { width: 132, aspectRatio: 16 / 9 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48, marginHorizontal: 20, borderRadius: 28, backgroundColor: C.s1 },
});
