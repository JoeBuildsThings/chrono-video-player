import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLibraryStore } from '../../store/useLibraryStore';
import { StreamEntry, VideoItem } from '../../core/types';
import { validateStreamUrl } from '../../core/errors/safeError';
import { isYouTubeUrl, playableFor, Quality, resolveYouTube, YouTubeInfo } from '../../services/youtube.service';
import { C, T } from '../tokens';
import { Thumb } from '../common/Thumb';
import { ScreenHeader, SectionTitle, pillStyles } from '../common/ScreenHeader';
import { clock, hostOf } from '../common/format';
import { openWithDefaults } from '../openVideo';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';

function kindOf(url: string): StreamEntry['kind'] {
  if (isYouTubeUrl(url)) return 'youtube';
  if (/\.m3u8(\?|$)/i.test(url)) return 'hls';
  if (/\.(mp4|mkv|webm|mov|avi|ts)(\?|$)/i.test(url)) return 'file';
  return 'other';
}

const KIND_LABEL: Record<StreamEntry['kind'], string> = { youtube: 'YouTube', hls: 'HLS', file: 'File', other: 'Stream' };

export const StreamsTab: React.FC = () => {
  const recent = useLibraryStore((s) => s.recentStreams);
  const addStreamToHistory = useLibraryStore((s) => s.addStreamToHistory);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yt, setYt] = useState<YouTubeInfo | null>(null);
  const [quality, setQuality] = useState<Quality>('auto');

  const playDirect = async (raw: string, title?: string) => {
    const check = validateStreamUrl(raw);
    if (!check.ok || !check.data) {
      setError(check.error || 'Invalid link');
      return;
    }
    const clean = check.data;
    const kind = kindOf(clean);
    const name = title || decodeURIComponent(clean.split('/').pop()?.split('?')[0] || hostOf(clean));
    await addStreamToHistory({ url: clean, title: name, kind, at: Date.now() });
    const item: VideoItem = {
      id: `net_${clean}`,
      filename: name,
      title: name,
      uri: clean,
      duration: 0,
      width: 0,
      height: 0,
      creationTime: Date.now(),
      modificationTime: Date.now(),
      albumId: 'network',
      folderName: hostOf(clean),
      isNetworkStream: true,
      sourceUrl: clean,
    };
    openWithDefaults(item, [item]);
  };

  const lookUpYouTube = async (raw: string) => {
    setBusy(true);
    setYt(null);
    try {
      const info = await resolveYouTube(raw);
      setYt(info);
      setQuality('auto');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this video');
    } finally {
      setBusy(false);
    }
  };

  const submit = (raw = url) => {
    setError(null);
    const v = raw.trim();
    if (!v) return;
    if (isYouTubeUrl(v)) void lookUpYouTube(v);
    else void playDirect(v);
  };

  const playYouTube = async (audioOnly: boolean) => {
    if (!yt) return;
    try {
      const p = playableFor(yt, quality, audioOnly);
      await addStreamToHistory({ url: yt.sourceUrl, title: yt.title, kind: 'youtube', thumbnail: yt.thumbnail ?? undefined, at: Date.now() });
      const item: VideoItem = {
        id: `yt_${yt.sourceUrl}`,
        filename: yt.title,
        title: yt.title,
        uri: p.uri,
        duration: yt.durationSec * 1000,
        width: 0,
        height: 0,
        creationTime: Date.now(),
        modificationTime: Date.now(),
        albumId: 'youtube',
        folderName: yt.uploader,
        isNetworkStream: true,
        thumbnail: yt.thumbnail ?? undefined,
        sourceUrl: yt.sourceUrl,
        extraMediaOptions: p.extraMediaOptions,
      };
      openWithDefaults(item, [item]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not play this video');
    }
  };

  const paste = async () => {
    const text = (await Clipboard.getStringAsync()).trim();
    if (text) {
      setUrl(text);
      submit(text);
    }
  };

  const header = (
    <View>
      <ScreenHeader title="Streams" />
      <View style={styles.inputRow}>
        <Ionicons name="link" size={18} color={C.faint} style={styles.inputIcon} />
        <TextInput
          value={url}
          onChangeText={(t) => {
            setUrl(t);
            setError(null);
          }}
          onSubmitEditing={() => submit()}
          placeholder="Paste a link"
          placeholderTextColor={C.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          style={styles.input}
        />
        <Pressable
          onPress={paste}
          style={styles.pasteBtn}
          hitSlop={2}
          accessibilityRole="button"
          accessibilityLabel="Paste link from clipboard"
        >
          <Ionicons name="clipboard-outline" size={18} color={C.fg} />
        </Pressable>
      </View>
      <Pressable
        style={[pillStyles.primary, styles.go, (!url.trim() || busy) && { opacity: 0.5 }]}
        disabled={!url.trim() || busy}
        onPress={() => submit()}
        accessibilityRole="button"
        accessibilityLabel="Play link"
        accessibilityState={{ disabled: !url.trim() || busy, busy }}
      >
        {busy ? <ActivityIndicator color={C.accentInk} /> : <Ionicons name="play" size={18} color={C.accentInk} />}
        <Text style={pillStyles.primaryText}>{busy ? 'Reading link' : 'Play'}</Text>
      </Pressable>
      {error && <Text style={styles.error}>{error}</Text>}

      {yt && (
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Thumb remote={yt.thumbnail ?? undefined} style={styles.ytThumb} radius={14} duration={yt.isLive ? 'LIVE' : clock(yt.durationSec * 1000)} />
            <View style={{ flex: 1 }}>
              <Text style={T.body} numberOfLines={3}>
                {yt.title}
              </Text>
              <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={1}>
                {yt.uploader}
              </Text>
            </View>
          </View>
          {!yt.isLive && (
            <View style={styles.qualities}>
              {(['auto', ...yt.qualities] as Quality[]).map((q) => {
                const on = q === quality;
                return (
                  <Pressable
                    key={String(q)}
                    style={[styles.q, on && styles.qOn]}
                    onPress={() => setQuality(q)}
                    hitSlop={{ top: 7, bottom: 7 }}
                    accessibilityRole="button"
                    accessibilityLabel={q === 'auto' ? 'Auto quality' : `${q} p quality`}
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.qText, on && styles.qTextOn]}>{q === 'auto' ? 'Auto' : `${q}p`}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable
              style={[pillStyles.primary, { flex: 1 }]}
              onPress={() => playYouTube(false)}
              accessibilityRole="button"
              accessibilityLabel="Play video"
            >
              <Ionicons name="play" size={18} color={C.accentInk} />
              <Text style={pillStyles.primaryText}>Play</Text>
            </Pressable>
            <Pressable
              style={[pillStyles.tonal, { flex: 1 }]}
              onPress={() => playYouTube(true)}
              accessibilityRole="button"
              accessibilityLabel="Play audio only"
            >
              <Ionicons name="headset-outline" size={18} color={C.fg} />
              <Text style={pillStyles.tonalText}>Audio only</Text>
            </Pressable>
          </View>
        </View>
      )}

      {recent.length > 0 && <View style={{ height: 28 }} />}
      {recent.length > 0 && <SectionTitle title="Recent" />}
    </View>
  );

  return (
    <FlatList
      data={recent}
      keyExtractor={(e) => e.url}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}
      renderItem={({ item: e }) => (
        <Pressable
          style={styles.recent}
          accessibilityRole="button"
          accessibilityLabel={`Play ${e.title}`}
          onPress={() => {
            setUrl(e.url);
            submit(e.url);
          }}
        >
          <Thumb remote={e.thumbnail} style={styles.recentThumb} radius={10} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={T.body} numberOfLines={1}>
              {e.title}
            </Text>
            <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
              {KIND_LABEL[e.kind]} · {hostOf(e.url)}
            </Text>
          </View>
          <Ionicons name="play-circle-outline" size={24} color={C.muted} />
        </Pressable>
      )}
    />
  );
};

const styles = StyleSheet.create({
  inputRow: { marginHorizontal: 20, height: 56, borderRadius: 28, backgroundColor: C.s2, flexDirection: 'row', alignItems: 'center' },
  inputIcon: { marginLeft: 20 },
  input: { flex: 1, color: C.fg, fontSize: 15, paddingHorizontal: 12, height: 56 },
  pasteBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.s3, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  go: { marginHorizontal: 20, marginTop: 12 },
  error: { color: C.danger, fontSize: 13, marginHorizontal: 24, marginTop: 10 },
  card: { marginHorizontal: 20, marginTop: 20, padding: 16, borderRadius: 28, backgroundColor: C.s1 },
  ytThumb: { width: 140, aspectRatio: 16 / 9 },
  qualities: { flexDirection: 'row', backgroundColor: C.s2, borderRadius: 999, padding: 4, marginTop: 16 },
  q: { flex: 1, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  qOn: { backgroundColor: C.accent },
  qText: { color: C.muted, fontSize: 13, fontWeight: '600', fontFamily: 'monospace' },
  qTextOn: { color: C.accentInk },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 8 },
  recentThumb: { width: 88, aspectRatio: 16 / 9 },
});
