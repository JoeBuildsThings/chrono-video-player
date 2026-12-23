import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { VLCPlayerTracks } from '@lunarr/vlc-player';
import { usePlayerStore, DECODER_ORDER } from '../../store/usePlayerStore';
import type { DecoderMode } from '../../core/types';
import { C } from '../tokens';
import { Chip, OptionRow, Sheet, SheetSection, sheetStyles } from './Sheet';
import { Slider } from './Slider';
import { DECODER_INFO, SPEED_MAX, SPEED_MIN, SPEED_PRESETS, SPEED_STEP, speedLabel } from './labels';

interface BaseProps {
  visible: boolean;
  onClose: () => void;
}

export const SpeedSheet: React.FC<BaseProps> = ({ visible, onClose }) => {
  const speed = usePlayerStore((s) => s.playbackSpeed);
  const setSpeed = usePlayerStore((s) => s.setPlaybackSpeed);
  const nudge = (delta: number) => setSpeed(Number((speed + delta).toFixed(2)));
  return (
    <Sheet visible={visible} onClose={onClose} title="Speed">
      <SheetSection label="Presets" trailing={speedLabel(speed)}>
        <View style={sheetStyles.row}>
          {SPEED_PRESETS.map((p) => (
            <Chip
              key={p}
              label={speedLabel(p)}
              selected={Math.abs(speed - p) < 0.001}
              onPress={() => setSpeed(p)}
              accessibilityLabel={`Speed ${speedLabel(p)}`}
            />
          ))}
        </View>
      </SheetSection>
      <SheetSection label="Fine adjustment">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable
            onPress={() => nudge(-SPEED_STEP)}
            style={sheetStyles.action}
            accessibilityRole="button"
            accessibilityLabel="Slower"
          >
            <Ionicons name="remove" size={18} color={C.fg} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Slider
              value={speed}
              min={SPEED_MIN}
              max={SPEED_MAX}
              step={SPEED_STEP}
              onChange={setSpeed}
              accessibilityLabel="Playback speed"
              accessibilityText={speedLabel(speed)}
            />
          </View>
          <Pressable
            onPress={() => nudge(SPEED_STEP)}
            style={sheetStyles.action}
            accessibilityRole="button"
            accessibilityLabel="Faster"
          >
            <Ionicons name="add" size={18} color={C.fg} />
          </Pressable>
        </View>
      </SheetSection>
      <Text style={sheetStyles.note}>Applies to this session. Set the default speed in Settings.</Text>
    </Sheet>
  );
};

export const DecoderSheet: React.FC<BaseProps & { onApply: (mode: DecoderMode) => void }> = ({
  visible,
  onClose,
  onApply,
}) => {
  const mode = usePlayerStore((s) => s.decoderMode);
  return (
    <Sheet visible={visible} onClose={onClose} title="Decoder">
      <View style={{ gap: 8 }}>
        {DECODER_ORDER.map((m) => (
          <OptionRow
            key={m}
            label={DECODER_INFO[m].title}
            detail={DECODER_INFO[m].detail}
            selected={m === mode}
            onPress={() => {
              onClose();
              if (m !== mode) onApply(m);
            }}
          />
        ))}
      </View>
      <Text style={sheetStyles.note}>
        Applies to this video only and reloads it at the current position. The label shows the mode you chose; the
        engine does not report which decoder it ends up using. Set the default decoder in Settings.
      </Text>
    </Sheet>
  );
};

export const TracksSheet: React.FC<
  BaseProps & {
    kind: 'audio' | 'subtitle';
    tracks: VLCPlayerTracks | null;
    onSelectAudio: (id: number) => void;
    onSelectEmbeddedSubtitle: (id: number) => void;
    onLoadSubtitleFile: () => void;
  }
> = ({ visible, onClose, kind, tracks, onSelectAudio, onSelectEmbeddedSubtitle, onLoadSubtitleFile }) => {
  const externals = usePlayerStore((s) => s.subtitleTracks);
  const activeExternal = usePlayerStore((s) => s.activeSubtitleId);
  const selectExternal = usePlayerStore((s) => s.selectSubtitleTrack);

  if (kind === 'audio') {
    // libVLC lists a "Disable" entry with id -1; only real tracks are shown.
    const list = (tracks?.audio ?? []).filter((t) => t.id >= 0);
    return (
      <Sheet visible={visible} onClose={onClose} title="Audio track">
        <View style={{ gap: 8 }}>
          {list.length === 0 ? <Text style={sheetStyles.note}>No audio tracks reported yet.</Text> : null}
          {list.map((t) => (
            <OptionRow
              key={t.id}
              label={t.name || `Track ${t.id}`}
              selected={tracks?.audioIndex === t.id}
              onPress={() => onSelectAudio(t.id)}
            />
          ))}
        </View>
      </Sheet>
    );
  }

  const embedded = tracks?.subtitle.filter((t) => t.id >= 0) ?? [];
  const embeddedOn = activeExternal === null ? tracks?.subtitleIndex ?? -1 : -2;
  return (
    <Sheet visible={visible} onClose={onClose} title="Subtitles">
      <View style={{ gap: 8 }}>
        <OptionRow
          label="Off"
          selected={activeExternal === null && embeddedOn < 0}
          onPress={() => onSelectEmbeddedSubtitle(-1)}
        />
        {embedded.map((t) => (
          <OptionRow
            key={`e${t.id}`}
            label={t.name || `Track ${t.id}`}
            selected={embeddedOn === t.id}
            onPress={() => onSelectEmbeddedSubtitle(t.id)}
          />
        ))}
        {externals.map((t) => (
          <OptionRow
            key={t.id}
            label={t.name}
            detail="From file"
            selected={activeExternal === t.id}
            onPress={() => selectExternal(t.id)}
          />
        ))}
      </View>
      <Pressable
        style={sheetStyles.action}
        onPress={onLoadSubtitleFile}
        accessibilityRole="button"
        accessibilityLabel="Load subtitle file"
      >
        <Ionicons name="document-text-outline" size={18} color={C.fg} />
        <Text style={sheetStyles.actionText}>Load SRT or VTT file</Text>
      </Pressable>
      <Text style={sheetStyles.note}>Size and delay are in the more menu.</Text>
    </Sheet>
  );
};
