import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../tokens';

// Session cache so a frame is only extracted once per file.
const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

function frameFor(uri: string): Promise<string | null> {
  if (cache.has(uri)) return Promise.resolve(cache.get(uri) ?? null);
  const inflight = pending.get(uri);
  if (inflight) return inflight;
  const job = VideoThumbnails.getThumbnailAsync(uri, { time: 12000, quality: 0.6 })
    .then((r) => r.uri)
    .catch(() =>
      VideoThumbnails.getThumbnailAsync(uri, { time: 0, quality: 0.6 })
        .then((r) => r.uri)
        .catch(() => null)
    )
    .then((result) => {
      cache.set(uri, result);
      pending.delete(uri);
      return result;
    });
  pending.set(uri, job);
  return job;
}

interface ThumbProps {
  uri?: string;
  remote?: string;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  duration?: string;
  progress?: number;
}

export const Thumb: React.FC<ThumbProps> = ({ uri, remote, style, radius = 12, duration, progress = 0 }) => {
  const [src, setSrc] = useState<string | null>(remote ?? (uri ? cache.get(uri) ?? null : null));

  useEffect(() => {
    let alive = true;
    if (remote) {
      setSrc(remote);
    } else if (uri && !uri.startsWith('http')) {
      frameFor(uri).then((r) => alive && setSrc(r));
    }
    return () => {
      alive = false;
    };
  }, [uri, remote]);

  return (
    <View style={[styles.box, { borderRadius: radius }, style]}>
      {src ? (
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.empty]}>
          <Ionicons name="film-outline" size={22} color={C.faint} />
        </View>
      )}
      {duration ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{duration}</Text>
        </View>
      ) : null}
      {progress > 0 ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, Math.max(3, progress * 100))}%` }]} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: C.s2 },
  empty: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { color: C.fg, fontSize: 10.5, fontFamily: 'monospace' },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.15)' },
  fill: { height: 3, backgroundColor: C.accent },
});
