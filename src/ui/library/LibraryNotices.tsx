import React from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibraryStore } from '../../store/useLibraryStore';
import { canChooseMoreVideos } from '../../services/scanner.service';
import { C, R, T } from '../tokens';
import { pillStyles } from '../common/ScreenHeader';

/** Shown in Library and Folders when the user allowed only some videos (Android 14+). */
export const LimitedAccessBanner: React.FC = () => {
  const accessLevel = useLibraryStore((s) => s.accessLevel);
  const chooseMoreVideos = useLibraryStore((s) => s.chooseMoreVideos);
  if (accessLevel !== 'limited') return null;

  return (
    <View style={styles.banner}>
      <View style={styles.bannerText}>
        <Ionicons name="eye-off-outline" size={18} color={C.accent} />
        <Text style={styles.bannerTitle}>Access to some videos only</Text>
      </View>
      <View style={styles.actions}>
        {canChooseMoreVideos() && (
          <Pressable
            style={[pillStyles.tonal, styles.smallBtn]}
            onPress={() => void chooseMoreVideos()}
            accessibilityRole="button"
            accessibilityLabel="Choose more videos"
          >
            <Text style={pillStyles.tonalText}>Choose more</Text>
          </Pressable>
        )}
        <Pressable
          style={[pillStyles.primary, styles.smallBtn]}
          onPress={() => void Linking.openSettings()}
          accessibilityRole="button"
          accessibilityLabel="Allow all videos in settings"
        >
          <Text style={pillStyles.primaryText}>Allow all</Text>
        </Pressable>
      </View>
    </View>
  );
};

/** The real error message with a Retry button. */
export const ErrorNotice: React.FC<{
  message: string;
  onRetry: () => void;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ message, onRetry, busy = false, style }) => (
  <View style={[styles.error, style]}>
    <View style={styles.bannerText}>
      <Ionicons name="alert-circle-outline" size={18} color={C.danger} />
      <Text style={styles.errorText} accessibilityRole="alert">
        {message}
      </Text>
    </View>
    <View style={styles.actions}>
      <Pressable
        style={[pillStyles.tonal, styles.smallBtn]}
        onPress={onRetry}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Retry"
        accessibilityState={{ disabled: busy, busy }}
      >
        {busy ? <ActivityIndicator color={C.fg} size="small" /> : <Text style={pillStyles.tonalText}>Retry</Text>}
      </Pressable>
    </View>
  </View>
);

/** The store error, if any, wired to the store retry. */
export const LibraryErrorNotice: React.FC = () => {
  const error = useLibraryStore((s) => s.error);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const retry = useLibraryStore((s) => s.retry);
  if (!error) return null;
  return <ErrorNotice message={error} onRetry={() => void retry()} busy={isLoading} />;
};

/** Banner and error together, for list headers. */
export const LibraryNotices: React.FC = () => (
  <>
    <LibraryErrorNotice />
    <LimitedAccessBanner />
  </>
);

/** Full screen loading state while the first scan runs. */
export const LibraryLoading: React.FC = () => (
  <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel="Loading videos">
    <ActivityIndicator color={C.accent} />
    <Text style={[T.label, styles.loadingText]}>Loading videos</Text>
  </View>
);

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 16,
    gap: 12,
    borderRadius: R.md,
    backgroundColor: C.accentSoft,
  },
  error: {
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 16,
    gap: 12,
    borderRadius: R.md,
    backgroundColor: C.s1,
    borderWidth: 1,
    borderColor: C.line,
  },
  bannerText: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bannerTitle: { ...T.body, flex: 1 },
  errorText: { ...T.body, color: C.danger, flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  smallBtn: { height: 40, paddingHorizontal: 18 },
  loading: { alignItems: 'center', marginTop: 48, gap: 12 },
  loadingText: { textAlign: 'center' },
});
