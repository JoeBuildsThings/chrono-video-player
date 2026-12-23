import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useSettingsStore, SubtitleSize } from '../../store/useSettingsStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { DecoderMode } from '../../core/types';
import { C, T } from '../tokens';
import { ScreenHeader } from '../common/ScreenHeader';
import { SPEED_PRESETS, speedLabel } from '../player/labels';
import { TAB_CONTENT_BOTTOM } from '../shell/TabBar';
import { CrashTestTrigger } from '../../crash/CrashTestTrigger';

const GITHUB_PROFILE = 'https://github.com/JoeBuildsThings';

function Segmented<V extends string | number>({
  value,
  options,
  onChange,
}: {
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
}) {
  return (
    <View style={styles.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, on && styles.segOn]}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
          >
            <Text style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const Row: React.FC<{ label: string; children?: React.ReactNode; stacked?: boolean }> = ({ label, children, stacked }) => (
  <View style={[styles.row, stacked && styles.rowStacked]}>
    <Text style={styles.rowLabel}>{label}</Text>
    {children}
  </View>
);

export const SettingsTab: React.FC = () => {
  const s = useSettingsStore();
  const clearHistory = useLibraryStore((st) => st.clearHistory);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: TAB_CONTENT_BOTTOM }}>
      <ScreenHeader title="Settings" />

      <Text style={styles.group}>Player defaults</Text>
      <Text style={styles.note}>Every video starts with these. Changes made in the player apply to that video only.</Text>
      <View style={styles.card}>
        <Row label="Default speed" stacked>
          <Segmented
            value={s.defaultSpeed}
            onChange={(v) => s.update({ defaultSpeed: v })}
            options={SPEED_PRESETS.map((v) => ({ value: v as number, label: speedLabel(v) }))}
          />
        </Row>
        <Row label="Resume where I left off">
          <Switch
            value={s.resumePosition}
            onValueChange={(v) => s.update({ resumePosition: v })}
            trackColor={{ false: C.s3, true: C.accent }}
            thumbColor={s.resumePosition ? C.accentInk : C.muted}
            accessibilityLabel="Resume where I left off"
          />
        </Row>
        <Row label="Default background play">
          <Switch
            value={s.backgroundAudio}
            onValueChange={(v) => s.update({ backgroundAudio: v })}
            trackColor={{ false: C.s3, true: C.accent }}
            thumbColor={s.backgroundAudio ? C.accentInk : C.muted}
            accessibilityLabel="Default background play"
          />
        </Row>
        <Row label="Default decoder" stacked>
          <Segmented<DecoderMode>
            value={s.defaultDecoder}
            onChange={(v) => s.update({ defaultDecoder: v })}
            options={[
              { value: 'HW+', label: 'HW+' },
              { value: 'HW', label: 'HW' },
              { value: 'SW', label: 'SW' },
            ]}
          />
        </Row>
      </View>

      <Text style={styles.group}>Subtitles</Text>
      <View style={styles.card}>
        <Row label="Default subtitle size" stacked>
          <Segmented<SubtitleSize>
            value={s.subtitleSize}
            onChange={(v) => s.update({ subtitleSize: v })}
            options={[
              { value: 'S', label: 'Small' },
              { value: 'M', label: 'Medium' },
              { value: 'L', label: 'Large' },
            ]}
          />
        </Row>
      </View>

      <Text style={styles.group}>Data</Text>
      <View style={styles.card}>
        <Pressable
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel="Clear watch history"
          onPress={() =>
            Alert.alert('Clear watch history?', undefined, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: () => void clearHistory() },
            ])
          }
        >
          <Text style={[styles.rowLabel, { color: C.danger }]}>Clear watch history</Text>
        </Pressable>
      </View>

      <Text style={styles.group}>About</Text>
      <View style={styles.card}>
        <Pressable
          style={styles.row}
          onPress={() => Linking.openURL(GITHUB_PROFILE)}
          accessibilityRole="link"
          accessibilityLabel="Open JoeBuildsThings on GitHub"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="logo-github" size={22} color={C.fg} />
            <View>
              <Text style={styles.rowLabel}>Built by JoeBuildsThings</Text>
              <Text style={[T.meta, { marginTop: 2 }]}>github.com/JoeBuildsThings</Text>
            </View>
          </View>
          <Ionicons name="open-outline" size={18} color={C.muted} />
        </Pressable>
        <Row label="Version">
          <CrashTestTrigger>
            <Text style={T.meta}>{version}</Text>
          </CrashTestTrigger>
        </Row>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  group: { color: C.muted, fontSize: 13, fontWeight: '600', marginHorizontal: 24, marginTop: 20, marginBottom: 8 },
  note: { color: C.faint, fontSize: 12.5, lineHeight: 18, marginHorizontal: 24, marginTop: -2, marginBottom: 10 },
  card: { marginHorizontal: 16, borderRadius: 24, backgroundColor: C.s1, overflow: 'hidden' },
  row: {
    minHeight: 60,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  rowLabel: { color: C.fg, fontSize: 15.5, fontWeight: '500' },
  seg: { flexDirection: 'row', backgroundColor: C.s2, borderRadius: 999, padding: 4 },
  segItem: { flex: 1, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.accent },
  segText: { color: C.muted, fontSize: 13, fontWeight: '600' },
  segTextOn: { color: C.accentInk },
});
