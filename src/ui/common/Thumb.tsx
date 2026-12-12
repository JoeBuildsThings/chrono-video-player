import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../tokens';
import { cachedThumbnail, forgetThumbnail, requestThumbnail } from '../../services/thumbnail.service';

interface ThumbProps {
  uri?: string;
  remote?: string;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  duration?: string;
  progress?: number;
}

export const Thumb: React.FC<ThumbProps> = ({ uri, remote, style, radius = 12, duration, progress = 0 }) => {
  const [src, setSrc] = useState<string | null>(remote ?? (uri ? cachedThumbnail(uri) ?? null : null));
  const [retried, setRetried] = useState(false);

  useEffect(() => {
    if (remote) {
      setSrc(remote);
      return undefined;
    }
    if (!uri || uri.startsWith('http')) return undefined;
    return requestThumbnail(uri, setSrc);
  }, [uri, remote, retried]);

  // A cached frame whose file Android cleared fails to load: forget it and extract once more.
  const onImageError = () => {
    if (!uri || remote || retried) return;
    forgetThumbnail(uri);
    setSrc(null);
    setRetried(true);
  };

  return (
    <View style={[styles.box, { borderRadius: radius }, style]}>
      {src ? (
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={onImageError} />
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
