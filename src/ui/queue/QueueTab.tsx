import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayerStore } from '../../store/usePlayerStore';
import { C, T } from '../tokens';
import { Thumb } from '../common/Thumb';
import { ScreenHeader } from '../common/ScreenHeader';
import { clock } from '../common/format';
import { openWithDefaults } from '../openVideo';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';

const HIT_SLOP = { top: 2, bottom: 2, left: 4, right: 4 };

export const QueueTab: React.FC = () => {
  const playlist = usePlayerStore((s) => s.playlist);
  const activeId = usePlayerStore((s) => s.activeVideo?.id);
  const moveInQueue = usePlayerStore((s) => s.moveInQueue);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);

  return (
    <FlatList
      data={playlist}
      keyExtractor={(v) => v.id}
      contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}
      ListHeaderComponent={<ScreenHeader title="Queue" subtitle={playlist.length ? `${playlist.length} videos` : undefined} />}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="list-outline" size={30} color={C.muted} />
          <Text style={[T.title, { marginTop: 14 }]}>Queue is empty</Text>
        </View>
      }
      renderItem={({ item: v, index }) => {
        const playing = v.id === activeId;
        return (
          <View style={styles.row}>
            <Pressable
              style={styles.main}
              onPress={() => openWithDefaults(v, playlist)}
              accessibilityRole="button"
              accessibilityLabel={`Play ${v.title}`}
            >
              <Text style={[styles.index, playing && { color: C.accent }]}>{playing ? '' : index + 1}</Text>
              {playing && <Ionicons name="volume-high" size={14} color={C.accent} style={styles.playingIcon} />}
              <Thumb uri={v.uri} remote={v.thumbnail} style={styles.thumb} duration={v.duration ? clock(v.duration) : undefined} />
              <Text style={[T.body, { flex: 1 }, playing && { color: C.accent }]} numberOfLines={2}>
                {v.title}
              </Text>
            </Pressable>
            <Pressable
              style={styles.hit}
              hitSlop={HIT_SLOP}
              disabled={index === 0}
              onPress={() => moveInQueue(index, index - 1)}
              accessibilityRole="button"
              accessibilityLabel={`Move ${v.title} up`}
              accessibilityState={{ disabled: index === 0 }}
            >
              <Ionicons name="chevron-up" size={20} color={index === 0 ? C.line : C.muted} />
            </Pressable>
            <Pressable
              style={styles.hit}
              hitSlop={HIT_SLOP}
              disabled={index === playlist.length - 1}
              onPress={() => moveInQueue(index, index + 1)}
              accessibilityRole="button"
              accessibilityLabel={`Move ${v.title} down`}
              accessibilityState={{ disabled: index === playlist.length - 1 }}
            >
              <Ionicons name="chevron-down" size={20} color={index === playlist.length - 1 ? C.line : C.muted} />
            </Pressable>
            <Pressable
              style={styles.hit}
              hitSlop={HIT_SLOP}
              onPress={() => removeFromQueue(v.id)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${v.title} from queue`}
            >
              <Ionicons name="close" size={20} color={C.muted} />
            </Pressable>
          </View>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 8 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  index: { width: 20, textAlign: 'center', color: C.muted, fontFamily: 'monospace', fontSize: 12 },
  playingIcon: { position: 'absolute', left: 3 },
  thumb: { width: 104, aspectRatio: 16 / 9 },
  hit: { width: 40, height: 44, marginHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48, marginHorizontal: 20, borderRadius: 28, backgroundColor: C.s1 },
});
