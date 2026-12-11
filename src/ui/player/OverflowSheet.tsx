import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { EQ_FREQUENCIES, EQ_PRESETS } from '../../core/constants/theme';
import { formatDurationMs, MINUS } from '../../engine/gesture.math';
import { C } from '../tokens';
import { Chip, Sheet, SheetSection, sheetStyles, Stepper } from './Sheet';
import { Slider } from './Slider';
import { percent, signedMs } from './labels';

const SLEEP_OPTIONS: (number | null)[] = [null, 15, 30, 45, 60];
const BOOST_OPTIONS = [0.5, 1, 1.25, 1.5, 2];
const DELAY_STEP_MS = 50;

/**
 * The more menu: subtitle panel, audio, sleep timer, A B repeat, equaliser and video info.
 * Everything here changes the current session only.
 */
export const OverflowSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  // Narrow selection: no position, so progress ticks do not re-render the panel.
  const s = usePlayerStore(
    useShallow((st) => ({
      activeVideo: st.activeVideo,
      abRepeat: st.abRepeat,
      sleepTimerRemainingSec: st.sleepTimerRemainingSec,
      subtitleFontSize: st.subtitleFontSize,
      setSubtitleFontSize: st.setSubtitleFontSize,
      subtitleOffsetMs: st.subtitleOffsetMs,
      adjustSubtitleOffset: st.adjustSubtitleOffset,
      audioOffsetMs: st.audioOffsetMs,
      adjustAudioOffset: st.adjustAudioOffset,
      volumeBoost: st.volumeBoost,
      setVolumeBoost: st.setVolumeBoost,
      setSleepTimer: st.setSleepTimer,
      setABPointA: st.setABPointA,
      setABPointB: st.setABPointB,
      clearABRepeat: st.clearABRepeat,
      activeEqPresetId: st.activeEqPresetId,
      eqBands: st.eqBands,
      setEqPreset: st.setEqPreset,
      setEqBandGain: st.setEqBandGain,
      durationMs: st.durationMs,
      decoderMode: st.decoderMode,
    }))
  );
  const video = s.activeVideo;
  const ab = s.abRepeat;
  const sleepMin = s.sleepTimerRemainingSec !== null ? Math.ceil(s.sleepTimerRemainingSec / 60) : null;

  const abStatus =
    ab.pointAMs === null
      ? 'Off'
      : ab.pointBMs === null
      ? `A ${formatDurationMs(ab.pointAMs)}`
      : `${formatDurationMs(ab.pointAMs)} to ${formatDurationMs(ab.pointBMs)}`;

  return (
    <Sheet visible={visible} onClose={onClose} title="More">
      <SheetSection label="Subtitle size" trailing={`${s.subtitleFontSize}`}>
        <Slider
          value={s.subtitleFontSize}
          min={12}
          max={34}
          step={1}
          onChange={s.setSubtitleFontSize}
          accessibilityLabel="Subtitle size"
          accessibilityText={`${s.subtitleFontSize}`}
        />
      </SheetSection>

      <SheetSection label="Subtitle delay">
        <Stepper
          value={signedMs(s.subtitleOffsetMs)}
          onMinus={() => s.adjustSubtitleOffset(-DELAY_STEP_MS)}
          onPlus={() => s.adjustSubtitleOffset(DELAY_STEP_MS)}
          onReset={s.subtitleOffsetMs !== 0 ? () => s.adjustSubtitleOffset(-s.subtitleOffsetMs) : undefined}
          minusLabel="Subtitles earlier"
          plusLabel="Subtitles later"
        />
      </SheetSection>

      <SheetSection label="Audio delay">
        <Stepper
          value={signedMs(s.audioOffsetMs)}
          onMinus={() => s.adjustAudioOffset(-DELAY_STEP_MS)}
          onPlus={() => s.adjustAudioOffset(DELAY_STEP_MS)}
          onReset={s.audioOffsetMs !== 0 ? () => s.adjustAudioOffset(-s.audioOffsetMs) : undefined}
          minusLabel="Audio earlier"
          plusLabel="Audio later"
        />
      </SheetSection>

      <SheetSection label="Volume" trailing={percent(s.volumeBoost)}>
        <View style={sheetStyles.row}>
          {BOOST_OPTIONS.map((v) => (
            <Chip
              key={v}
              label={percent(v)}
              selected={Math.abs(s.volumeBoost - v) < 0.03}
              onPress={() => s.setVolumeBoost(v)}
              accessibilityLabel={`Volume ${percent(v)}`}
            />
          ))}
        </View>
      </SheetSection>

      <SheetSection label="Sleep timer" trailing={sleepMin !== null ? `${sleepMin} min left` : 'Off'}>
        <View style={sheetStyles.row}>
          {SLEEP_OPTIONS.map((m) => (
            <Chip
              key={String(m)}
              label={m === null ? 'Off' : `${m} min`}
              selected={m === null ? sleepMin === null : sleepMin === m}
              onPress={() => s.setSleepTimer(m)}
              accessibilityLabel={m === null ? 'Sleep timer off' : `Sleep in ${m} minutes`}
            />
          ))}
        </View>
      </SheetSection>

      <SheetSection label="A B repeat" trailing={abStatus}>
        <View style={sheetStyles.row}>
          <Chip
            label="Set A"
            selected={ab.pointAMs !== null}
            onPress={() => s.setABPointA(usePlayerStore.getState().positionMs)}
            accessibilityLabel="Set point A here"
          />
          <Chip
            label="Set B"
            selected={ab.pointBMs !== null}
            onPress={() => s.setABPointB(usePlayerStore.getState().positionMs)}
            accessibilityLabel="Set point B here"
          />
          <Chip label="Clear" onPress={s.clearABRepeat} accessibilityLabel="Clear A B repeat" />
        </View>
      </SheetSection>

      <SheetSection label="Equaliser">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
          {EQ_PRESETS.map((p) => (
            <Chip key={p.id} label={p.name} selected={s.activeEqPresetId === p.id} onPress={() => s.setEqPreset(p.id, [...p.bands])} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
          {EQ_FREQUENCIES.map((freq, i) => {
            const gain = s.eqBands[i];
            const gainText = gain > 0 ? `+${gain}` : gain < 0 ? `${MINUS}${Math.abs(gain)}` : '0';
            return (
              <View key={freq} style={styles.band}>
                <Pressable
                  style={styles.bandBtn}
                  onPress={() => s.setEqBandGain(i, gain + 2)}
                  accessibilityRole="button"
                  accessibilityLabel={`Raise ${freq}`}
                >
                  <Ionicons name="add" size={16} color={C.fg} />
                </Pressable>
                <Text style={styles.bandValue}>{gainText} dB</Text>
                <Pressable
                  style={styles.bandBtn}
                  onPress={() => s.setEqBandGain(i, gain - 2)}
                  accessibilityRole="button"
                  accessibilityLabel={`Lower ${freq}`}
                >
                  <Ionicons name="remove" size={16} color={C.fg} />
                </Pressable>
                <Text style={styles.bandFreq}>{freq}</Text>
              </View>
            );
          })}
        </ScrollView>
      </SheetSection>

      {video ? (
        <SheetSection label="Video info">
          <View style={styles.info}>
            <InfoRow k="Title" v={video.title} />
            <InfoRow k="Folder" v={video.folderName} />
            {video.width > 0 && video.height > 0 ? <InfoRow k="Size" v={`${video.width} x ${video.height}`} /> : null}
            <InfoRow k="Length" v={formatDurationMs(s.durationMs || video.duration)} />
            <InfoRow k="Decoder" v={`${s.decoderMode} (chosen)`} />
            <InfoRow k="Source" v={video.isNetworkStream ? 'Stream' : 'File'} />
          </View>
        </SheetSection>
      ) : null}
    </Sheet>
  );
};

const InfoRow: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoKey}>{k}</Text>
    <Text style={styles.infoVal} numberOfLines={2}>
      {v}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  hRow: { gap: 8 },
  band: { alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  bandBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  bandValue: { color: C.fg, fontSize: 12, fontFamily: 'monospace' },
  bandFreq: { color: C.faint, fontSize: 11 },
  info: { backgroundColor: C.s2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  infoRow: { flexDirection: 'row', gap: 12, paddingVertical: 7 },
  infoKey: { width: 64, color: C.muted, fontSize: 13 },
  infoVal: { flex: 1, color: C.fg, fontSize: 13 },
});
