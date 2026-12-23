import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SortField, VideoItem } from '../../core/types';
import { C, T } from '../tokens';
import { Thumb } from '../common/Thumb';
import { ScreenHeader, SectionTitle, pillStyles } from '../common/ScreenHeader';
import { clock, minutesLeft, resolutionLabel, shortDate } from '../common/format';
import { openWithDefaults, pickAndOpenFile } from '../openVideo';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';
import { LibraryLoading, LibraryNotices, LimitedAccessBanner } from './LibraryNotices';

const SORTS: SortField[] = ['date', 'title', 'duration'];
const SORT_LABEL: Record<string, string> = { date: 'Date', title: 'Name', duration: 'Length', size: 'Size' };

export const LibraryTab: React.FC = () => {
  const { allVideos, folders, historyMap, isLoading, error, refreshLibrary, sortField, sortOrder, setSorting } =
    useLibraryStore();
  const enqueue = usePlayerStore((s) => s.enqueue);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState<string>('All');

  const continueList = useMemo(
    () =>
      allVideos
        .map((v) => ({ v, h: historyMap[v.id] }))
        .filter(({ h }) => h && h.lastPositionMs > 1000 && h.lastPositionMs < h.durationMs - 5000)
        .sort((a, b) => b.h.updatedAt - a.h.updatedAt)
        .map(({ v }) => v)
        .slice(0, 8),
    [allVideos, historyMap]
  );
  const recent = useMemo(
    () => [...allVideos].sort((a, b) => b.creationTime - a.creationTime).slice(0, 10),
    [allVideos]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = allVideos.filter(
      (v) => (folder === 'All' || v.folderName === folder) && (!q || v.title.toLowerCase().includes(q))
    );
    const dir = sortOrder === 'asc' ? 1 : -1;
    list = [...list].sort((a, b) => {
      if (sortField === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortField === 'duration') return (a.duration - b.duration) * dir;
      return (a.modificationTime - b.modificationTime) * dir;
    });
    return list;
  }, [allVideos, folder, query, sortField, sortOrder]);

  const browsing = !query && folder === 'All';
  const [hero, ...moreContinue] = continueList;
  const progressOf = (v: VideoItem) => {
    const h = historyMap[v.id];
    return h && h.durationMs > 0 ? h.lastPositionMs / h.durationMs : 0;
  };

  const header = (
    <View>
      <ScreenHeader
        title="Library"
        subtitle={`${allVideos.length} videos · ${folders.length} folders`}
        trailing={
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Pressable
              style={pillStyles.iconBtn}
              hitSlop={2}
              onPress={pickAndOpenFile}
              accessibilityRole="button"
              accessibilityLabel="Open file"
            >
              <Ionicons name="folder-open-outline" size={20} color={C.fg} />
            </Pressable>
            <Pressable
              style={pillStyles.iconBtn}
              hitSlop={2}
              onPress={() => {
                if (searchOpen) setQuery('');
                setSearchOpen(!searchOpen);
              }}
              accessibilityRole="button"
              accessibilityLabel={searchOpen ? 'Close search' : 'Search'}
              accessibilityState={{ expanded: searchOpen }}
            >
              <Ionicons name={searchOpen ? 'close' : 'search'} size={20} color={C.fg} />
            </Pressable>
          </View>
        }
      />
      <LibraryNotices />
      {searchOpen && (
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={C.faint} style={{ position: 'absolute', left: 36, top: 16 }} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={C.muted}
            style={styles.search}
          />
        </View>
      )}

      {browsing && hero && (
        <View style={{ marginBottom: 32 }}>
          <Pressable
            style={styles.hero}
            onPress={() => openWithDefaults(hero, continueList)}
            accessibilityRole="button"
            accessibilityLabel={`Continue watching ${hero.title}`}
          >
            <Thumb uri={hero.uri} remote={hero.thumbnail} style={StyleSheet.absoluteFill} radius={28} />
            <View style={styles.heroScrim} />
            <View style={styles.heroText}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroKicker}>Continue</Text>
                <Text style={styles.heroTitle} numberOfLines={2}>
                  {hero.title}
                </Text>
                <Text style={styles.heroMeta}>
                  {minutesLeft(historyMap[hero.id].lastPositionMs, historyMap[hero.id].durationMs)}
                </Text>
              </View>
              <View style={styles.heroPlay}>
                <Ionicons name="play" size={26} color={C.accentInk} style={{ marginLeft: 3 }} />
              </View>
            </View>
            <View style={styles.heroTrack}>
              <View style={[styles.heroFill, { width: `${progressOf(hero) * 100}%` }]} />
            </View>
          </Pressable>
          {moreContinue.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {moreContinue.map((v) => (
                <Pressable
                  key={v.id}
                  style={{ width: 190 }}
                  onPress={() => openWithDefaults(v, continueList)}
                  accessibilityRole="button"
                  accessibilityLabel={`Continue watching ${v.title}`}
                >
                  <Thumb uri={v.uri} style={styles.wide} radius={16} progress={progressOf(v)} />
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {v.title}
                  </Text>
                  <Text style={T.meta}>{minutesLeft(historyMap[v.id].lastPositionMs, historyMap[v.id].durationMs)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {browsing && recent.length > 0 && (
        <View style={{ marginBottom: 32 }}>
          <SectionTitle title="Recently added" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {recent.map((v) => (
              <Pressable
                key={v.id}
                style={{ width: 150 }}
                onPress={() => openWithDefaults(v, recent)}
                accessibilityRole="button"
                accessibilityLabel={`Play ${v.title}`}
              >
                <Thumb uri={v.uri} style={styles.poster} radius={16} duration={clock(v.duration)} />
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {v.title}
                </Text>
                <Text style={T.meta}>
                  {resolutionLabel(v)} · {shortDate(v.creationTime)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <SectionTitle
        title={query ? 'Results' : 'All videos'}
        trailing={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable
              style={styles.sortBtn}
              hitSlop={{ top: 8, bottom: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${SORT_LABEL[sortField]}`}
              onPress={() => setSorting(SORTS[(SORTS.indexOf(sortField) + 1) % SORTS.length], sortOrder)}
            >
              <Text style={T.label}>{SORT_LABEL[sortField]}</Text>
            </Pressable>
            <Pressable
              style={styles.sortIcon}
              hitSlop={8}
              accessibilityRole="button"
              onPress={() => setSorting(sortField, sortOrder === 'asc' ? 'desc' : 'asc')}
              accessibilityLabel={sortOrder === 'asc' ? 'Sort order ascending' : 'Sort order descending'}
            >
              <Ionicons name={sortOrder === 'asc' ? 'arrow-up' : 'arrow-down'} size={16} color={C.muted} />
            </Pressable>
          </View>
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.shelf, { marginBottom: 12 }]}>
        {['All', ...folders.map((f) => f.name)].map((name) => {
          const on = folder === name;
          return (
            <Pressable
              key={name}
              style={[pillStyles.chip, on && pillStyles.chipActive]}
              onPress={() => setFolder(name)}
              hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="button"
              accessibilityLabel={`Show ${name} folder`}
              accessibilityState={{ selected: on }}
            >
              <Text style={[pillStyles.chipText, on && pillStyles.chipTextActive]}>{name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  if (isLoading && allVideos.length === 0 && !error) {
    return (
      <View style={styles.fill}>
        <ScreenHeader title="Library" />
        <LimitedAccessBanner />
        <LibraryLoading />
      </View>
    );
  }

  return (
    <FlatList
      data={visible}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={header}
      contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refreshLibrary} tintColor={C.accent} colors={[C.accent]} progressBackgroundColor={C.s2} />}
      initialNumToRender={8}
      windowSize={7}
      ListEmptyComponent={
        // With an error and nothing listed, the error notice in the header is the whole state.
        error && !allVideos.length ? undefined : (
          <View style={styles.empty}>
            <Ionicons name="film-outline" size={30} color={C.muted} />
            <Text style={[T.title, { marginTop: 14 }]}>{allVideos.length ? 'Nothing matches' : 'No videos yet'}</Text>
            {!allVideos.length && (
              <Pressable
                style={[pillStyles.primary, { marginTop: 20 }]}
                onPress={refreshLibrary}
                accessibilityRole="button"
                accessibilityLabel="Scan again"
              >
                <Text style={pillStyles.primaryText}>Scan again</Text>
              </Pressable>
            )}
          </View>
        )
      }
      renderItem={({ item: v }) => (
        <View style={styles.row}>
          <Pressable
            style={styles.rowMain}
            onPress={() => openWithDefaults(v, visible)}
            accessibilityRole="button"
            accessibilityLabel={`Play ${v.title}`}
          >
            <Thumb uri={v.uri} style={styles.rowThumb} radius={12} duration={clock(v.duration)} progress={progressOf(v)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={T.body} numberOfLines={2}>
                {v.title}
              </Text>
              <Text style={[T.meta, { marginTop: 4 }]}>
                {resolutionLabel(v)} · {clock(v.duration)}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {v.folderName} · {shortDate(v.modificationTime)}
              </Text>
            </View>
          </Pressable>
          <Pressable
            style={styles.queueBtn}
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
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  searchWrap: { paddingHorizontal: 20, marginBottom: 16 },
  search: {
    height: 48,
    borderRadius: 24,
    backgroundColor: C.s2,
    color: C.fg,
    fontSize: 15,
    paddingLeft: 44,
    paddingRight: 16,
  },
  hero: { marginHorizontal: 20, aspectRatio: 16 / 9, borderRadius: 28, overflow: 'hidden', backgroundColor: C.s2 },
  heroScrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 20, flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  heroKicker: { color: C.accent, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', letterSpacing: -0.3, lineHeight: 25 },
  heroMeta: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontFamily: 'monospace', marginTop: 6 },
  heroPlay: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  heroTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.15)' },
  heroFill: { height: 4, backgroundColor: C.accent },
  shelf: { paddingHorizontal: 20, gap: 12, paddingTop: 12 },
  wide: { width: '100%', aspectRatio: 16 / 9 },
  poster: { width: '100%', aspectRatio: 4 / 5 },
  cardTitle: { color: C.fg, fontSize: 14, fontWeight: '500', marginTop: 8, lineHeight: 19 },
  sortBtn: { height: 32, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 16 },
  sortIcon: { width: 32, height: 32, marginLeft: 8, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 8 },
  rowThumb: { width: 132, aspectRatio: 16 / 9 },
  rowSub: { fontSize: 12, color: C.muted, marginTop: 1 },
  queueBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48, marginHorizontal: 20, borderRadius: 28, backgroundColor: C.s1 },
});
