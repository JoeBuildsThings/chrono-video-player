import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { C } from '../tokens';
import { SeekBar } from './SeekBar';
import { ASPECT_LABEL, speedLabel } from './labels';

export type SheetId = 'speed' | 'decoder' | 'audio' | 'subtitle' | 'more';

/** Stable callbacks from the player host. */
export interface PlayerActions {
  back: () => void;
  minimise: () => void;
  togglePlay: () => void;
  previous: () => void;
  next: () => void;
  seek: (ms: number) => void;
  openSheet: (id: SheetId) => void;
  cycleDecoder: () => void;
  toggleBackground: () => void;
  rotate: () => void;
  screenshot: () => void;
  toggleLock: () => void;
  cycleAspect: () => void;
  /** Keeps the controls on screen a little longer. */
  poke: () => void;
}

type IconName = keyof typeof Ionicons.glyphMap;

/** Left rail button size: room for a "1.25X" label, above the 44dp minimum. */
const RAIL = 48;

const RoundButton: React.FC<{
  icon?: IconName;
  text?: string;
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: number;
}> = ({ icon, text, label, onPress, onLongPress, active, disabled, size = 44 }) => (
  <Pressable
    onPress={onPress}
    onLongPress={onLongPress}
    disabled={disabled}
    hitSlop={4}
    style={[
      styles.round,
      { width: size, height: size, borderRadius: size / 2 },
      active && styles.roundOn,
      disabled && styles.disabled,
    ]}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected: Boolean(active), disabled: Boolean(disabled) }}
  >
    {icon ? <Ionicons name={icon} size={Math.round(size * 0.45)} color={active ? C.accentInk : C.fg} /> : null}
    {text ? <Text style={[styles.roundText, active && styles.roundTextOn]}>{text}</Text> : null}
  </Pressable>
);

export const TopBar: React.FC<{ landscape: boolean; actions: PlayerActions }> = ({ landscape, actions }) => {
  const { title, decoder } = usePlayerStore(
    useShallow((s) => ({ title: s.activeVideo?.title ?? '', decoder: s.decoderMode }))
  );
  return (
    <View style={styles.top} pointerEvents="box-none">
      <RoundButton icon="arrow-back" label="Close player" onPress={actions.back} />
      <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
        {title}
      </Text>
      {landscape ? (
        <>
          <RoundButton icon="musical-notes-outline" label="Audio track" onPress={() => actions.openSheet('audio')} />
          <RoundButton icon="text" label="Subtitles" onPress={() => actions.openSheet('subtitle')} />
        </>
      ) : null}
      <Pressable
        onPress={() => actions.openSheet('decoder')}
        onLongPress={actions.cycleDecoder}
        style={styles.decoder}
        accessibilityRole="button"
        accessibilityLabel={`Decoder ${decoder}. Tap to choose, long press to switch to the next`}
      >
        <Text style={styles.decoderText}>{decoder}</Text>
      </Pressable>
      <RoundButton icon="ellipsis-vertical" label="More options" onPress={() => actions.openSheet('more')} />
    </View>
  );
};

export const LeftRail: React.FC<{ actions: PlayerActions; canScreenshot: boolean }> = ({ actions, canScreenshot }) => {
  const { speed, background } = usePlayerStore(
    useShallow((s) => ({ speed: s.playbackSpeed, background: s.isBackgroundAudioEnabled }))
  );
  return (
    <View style={styles.rail} pointerEvents="box-none">
      <RoundButton
        text={speedLabel(speed)}
        label={`Speed ${speedLabel(speed)}`}
        active={speed !== 1}
        onPress={() => actions.openSheet('speed')}
        size={RAIL}
      />
      <RoundButton
        icon="headset-outline"
        label={background ? 'Background play on' : 'Background play off'}
        active={background}
        onPress={actions.toggleBackground}
        size={RAIL}
      />
      <RoundButton icon="phone-portrait-outline" label="Rotate" onPress={actions.rotate} size={RAIL} />
      {canScreenshot ? <RoundButton icon="camera-outline" label="Screenshot" onPress={actions.screenshot} size={RAIL} /> : null}
    </View>
  );
};

export const CenterTransport: React.FC<{ actions: PlayerActions; compact?: boolean }> = ({ actions, compact }) => {
  const { isPlaying, isBuffering, hasNext } = usePlayerStore(
    useShallow((s) => {
      const idx = s.activeVideo ? s.playlist.findIndex((v) => v.id === s.activeVideo?.id) : -1;
      return { isPlaying: s.isPlaying, isBuffering: s.isBuffering, hasNext: idx >= 0 && idx + 1 < s.playlist.length };
    })
  );
  const big = compact ? 64 : 76;
  return (
    <View style={[styles.center, compact && styles.centerCompact]} pointerEvents="box-none">
      <RoundButton icon="play-skip-back" label="Previous" onPress={actions.previous} size={52} />
      <Pressable
        onPress={actions.togglePlay}
        style={[styles.play, { width: big, height: big, borderRadius: big / 2 }]}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
      >
        {isBuffering && isPlaying ? (
          <ActivityIndicator color={C.accentInk} />
        ) : (
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={compact ? 28 : 34} color={C.accentInk} style={!isPlaying && styles.playNudge} />
        )}
      </Pressable>
      <RoundButton icon="play-skip-forward" label="Next" onPress={actions.next} size={52} disabled={!hasNext} />
    </View>
  );
};

export const LandscapeBottom: React.FC<{ actions: PlayerActions }> = ({ actions }) => {
  const aspect = usePlayerStore((s) => s.aspectRatio);
  return (
    <View style={styles.bottom} pointerEvents="box-none">
      <SeekBar onSeek={actions.seek} onInteract={actions.poke} />
      <View style={styles.bottomRow} pointerEvents="box-none">
        <RoundButton icon="lock-open-outline" label="Lock controls" onPress={actions.toggleLock} />
        <Pressable
          onPress={actions.cycleAspect}
          style={styles.aspect}
          accessibilityRole="button"
          accessibilityLabel={`Aspect ${ASPECT_LABEL[aspect]}. Tap for the next mode`}
        >
          <Ionicons name="scan-outline" size={18} color={C.fg} />
          <Text style={styles.aspectText}>{ASPECT_LABEL[aspect]}</Text>
        </Pressable>
        <View style={styles.flex} />
        <Pressable
          onPress={actions.minimise}
          style={styles.aspect}
          accessibilityRole="button"
          accessibilityLabel="Mini player. Keeps playing in a small window inside the app"
        >
          <Ionicons name="contract-outline" size={18} color={C.fg} />
          <Text style={styles.aspectText}>Mini player</Text>
        </Pressable>
      </View>
    </View>
  );
};

const Chip: React.FC<{ icon: IconName; label: string; a11y: string; onPress: () => void; active?: boolean }> = ({
  icon,
  label,
  a11y,
  onPress,
  active,
}) => (
  <Pressable
    onPress={onPress}
    style={[styles.chip, active && styles.chipOn]}
    accessibilityRole="button"
    accessibilityLabel={a11y}
    accessibilityState={{ selected: Boolean(active) }}
  >
    <Ionicons name={icon} size={16} color={active ? C.accentInk : C.fg} />
    <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
  </Pressable>
);

/** Portrait: one horizontally scrolling row. Lock, Speed, Audio and Subtitle fit at 360dp. */
export const PortraitChips: React.FC<{ actions: PlayerActions }> = ({ actions }) => {
  const { speed, background, aspect } = usePlayerStore(
    useShallow((s) => ({ speed: s.playbackSpeed, background: s.isBackgroundAudioEnabled, aspect: s.aspectRatio }))
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <Chip icon="lock-open-outline" label="Lock" a11y="Lock controls" onPress={actions.toggleLock} />
      <Chip
        icon="speedometer-outline"
        label={speedLabel(speed)}
        a11y={`Speed ${speedLabel(speed)}`}
        active={speed !== 1}
        onPress={() => actions.openSheet('speed')}
      />
      <Chip icon="musical-notes-outline" label="Audio" a11y="Audio track" onPress={() => actions.openSheet('audio')} />
      <Chip icon="text" label="Subtitle" a11y="Subtitles" onPress={() => actions.openSheet('subtitle')} />
      <Chip
        icon="headset-outline"
        label="Background"
        a11y={background ? 'Background play on' : 'Background play off'}
        active={background}
        onPress={actions.toggleBackground}
      />
      <Chip icon="phone-landscape-outline" label="Rotate" a11y="Rotate" onPress={actions.rotate} />
      <Chip icon="scan-outline" label={ASPECT_LABEL[aspect]} a11y={`Aspect ${ASPECT_LABEL[aspect]}`} onPress={actions.cycleAspect} />
      <Chip icon="contract-outline" label="Mini" a11y="Mini player" onPress={actions.minimise} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  round: { backgroundColor: 'rgba(22,24,26,0.78)', alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: C.accent },
  roundText: { color: C.fg, fontSize: 12.5, fontWeight: '700', fontFamily: 'monospace' },
  roundTextOn: { color: C.accentInk },
  disabled: { opacity: 0.35 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 56 },
  title: { flex: 1, color: C.fg, fontSize: 15.5, fontWeight: '600', marginHorizontal: 4 },
  decoder: {
    height: 44,
    minWidth: 56,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(22,24,26,0.78)',
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decoderText: { color: C.accent, fontSize: 13, fontWeight: '700', fontFamily: 'monospace' },
  rail: { gap: 12, alignItems: 'center' },
  center: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 44,
  },
  centerCompact: { gap: 32 },
  play: { backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  playNudge: { marginLeft: 4 },
  bottom: { gap: 2 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  aspect: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(22,24,26,0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aspectText: { color: C.fg, fontSize: 13.5, fontWeight: '600' },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: { height: 44, paddingHorizontal: 11, borderRadius: 22, backgroundColor: C.s2, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { backgroundColor: C.accent },
  chipText: { color: C.fg, fontSize: 13, fontWeight: '500' },
  chipTextOn: { color: C.accentInk },
});
