import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator } from 'react-native';
import { useLibraryStore } from '../../store/useLibraryStore';
import { ErrorNotice } from './LibraryNotices';
import { SurfaceCard } from '../common/SurfaceCard';
import { LIGHT_THEME as THEME } from '../../core/constants/lightTheme';
import { PermissionStatusType } from '../../core/types';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';
import { C } from '../tokens';

interface PermissionGateProps {
  status: PermissionStatusType;
  onRequestPermission: () => void;
  onOpenNetworkStream: () => void;
  onPickExternalVideo: () => void;
}

export const PermissionGate: React.FC<PermissionGateProps> = ({
  status,
  onRequestPermission,
  onOpenNetworkStream,
  onPickExternalVideo,
}) => {
  const isBlocked = status === 'blocked';
  // Permission and scan errors are shown as they are, never turned into "denied".
  const error = useLibraryStore((s) => s.error);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const retry = useLibraryStore((s) => s.retry);

  return (
    <View style={styles.container}>
      <SurfaceCard style={styles.card} intensity={45} heavy>
        <View style={styles.iconCircle}>
          <Ionicons name="folder-open-outline" size={38} color={THEME.colors.accentCyan} />
        </View>

        <Text style={styles.title} accessibilityRole="header">
          Allow video access
        </Text>
        <Text style={styles.subtitle}>
          {isBlocked
            ? 'Access is off. Turn on Videos in settings.'
            : 'Chrono Player lists the videos on this phone by folder.'}
        </Text>

        <View style={styles.featureList}>
          <View style={styles.featureRow}>
            <Ionicons name="shield-checkmark-outline" size={18} color={THEME.colors.accentElectric} />
            <Text style={styles.featureText}>Indexed on this phone only</Text>
          </View>
          <View style={styles.featureRow}>
            <Ionicons name="layers-outline" size={18} color={THEME.colors.accentElectric} />
            <Text style={styles.featureText}>Folders and resume</Text>
          </View>
        </View>

        {error ? (
          <ErrorNotice message={error} onRetry={() => void retry()} busy={isLoading} style={styles.error} />
        ) : null}

        {isBlocked ? (
          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.85}
            onPress={() => void Linking.openSettings()}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
          >
            <Ionicons name="settings-outline" size={18} color={PRIMARY_INK} />
            <Text style={styles.primaryButtonText}>Open settings</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.85}
            onPress={onRequestPermission}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Allow video access"
            accessibilityState={{ disabled: isLoading, busy: isLoading }}
          >
            {isLoading ? (
              <ActivityIndicator color={PRIMARY_INK} size="small" />
            ) : (
              <Ionicons name="lock-open-outline" size={18} color={PRIMARY_INK} />
            )}
            <Text style={styles.primaryButtonText}>{isLoading ? 'Checking' : 'Allow access'}</Text>
          </TouchableOpacity>
        )}

        <View style={styles.divider} />

        <Text style={styles.fallbackLabel}>Or play without access</Text>
        <View style={styles.fallbackRow}>
          <TouchableOpacity
            style={styles.secondaryButton}
            activeOpacity={0.8}
            onPress={onPickExternalVideo}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            accessibilityLabel="Open a video file"
          >
            <Ionicons name="document-attach-outline" size={16} color={THEME.colors.accentCyan} />
            <Text style={styles.secondaryButtonText}>Open a file</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            activeOpacity={0.8}
            onPress={onOpenNetworkStream}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            accessibilityLabel="Play a network stream"
          >
            <Ionicons name="globe-outline" size={16} color={THEME.colors.accentCyan} />
            <Text style={styles.secondaryButtonText}>Network stream</Text>
          </TouchableOpacity>
        </View>
      </SurfaceCard>
    </View>
  );
};

/** Dark ink on the light blue accent, matching the primary pill in tokens. */
const PRIMARY_INK = C.accentInk;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: THEME.spacing.xl,
    paddingBottom: TAB_CONTENT_BOTTOM,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    padding: THEME.spacing.xl,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: THEME.colors.glassSurfaceLight,
    borderWidth: 1,
    borderColor: THEME.colors.borderSpecular,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: THEME.spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.colors.textPrimary,
    textAlign: 'center',
    marginBottom: THEME.spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
    marginBottom: THEME.spacing.lg,
  },
  featureList: {
    gap: THEME.spacing.sm,
    marginBottom: THEME.spacing.xl,
    backgroundColor: THEME.colors.glassSurfaceLight,
    padding: THEME.spacing.md,
    borderRadius: THEME.radius.md,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: THEME.spacing.sm,
  },
  featureText: {
    fontSize: 13,
    color: THEME.colors.textPrimary,
    flex: 1,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: THEME.spacing.sm,
    backgroundColor: THEME.colors.accentCobalt,
    paddingVertical: 14,
    borderRadius: THEME.radius.md,
    borderWidth: 1,
    borderColor: THEME.colors.accentCyan,
  },
  primaryButtonText: {
    color: PRIMARY_INK,
    fontSize: 15,
    fontWeight: '700',
  },
  error: {
    marginHorizontal: 0,
    marginBottom: THEME.spacing.lg,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.colors.borderSubtle,
    marginVertical: THEME.spacing.lg,
  },
  fallbackLabel: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
    marginBottom: THEME.spacing.sm,
  },
  fallbackRow: {
    flexDirection: 'row',
    gap: THEME.spacing.sm,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: THEME.radius.md,
    backgroundColor: THEME.colors.glassSurfaceLight,
    borderWidth: 1,
    borderColor: THEME.colors.borderSpecular,
  },
  secondaryButtonText: {
    color: THEME.colors.accentCyan,
    fontSize: 13,
    fontWeight: '600',
  },
});
