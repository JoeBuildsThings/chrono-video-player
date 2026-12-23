import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../tokens';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

/**
 * Player panel: a bottom sheet in portrait, a side panel in landscape so the video
 * stays visible. Gesture handler needs its own root inside a Modal on Android.
 */
export const Sheet: React.FC<SheetProps> = ({ visible, onClose, title, children }) => {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <GestureHandlerRootView style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close panel">
          <View style={styles.backdrop} />
        </Pressable>
        <View style={[styles.panel, landscape ? styles.side : styles.bottom]}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.fg} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

export const SheetSection: React.FC<{ label: string; children: React.ReactNode; trailing?: string }> = ({
  label,
  children,
  trailing,
}) => (
  <View style={styles.section}>
    <View style={styles.sectionHead}>
      <Text style={styles.sectionLabel}>{label}</Text>
      {trailing ? <Text style={styles.sectionValue}>{trailing}</Text> : null}
    </View>
    {children}
  </View>
);

/** Radio style row with a tick on the active option. */
export const OptionRow: React.FC<{
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
}> = ({ label, detail, selected, onPress }) => (
  <Pressable
    onPress={onPress}
    style={[styles.option, selected && styles.optionOn]}
    accessibilityRole="radio"
    accessibilityState={{ selected }}
    accessibilityLabel={detail ? `${label}. ${detail}` : label}
  >
    <View style={styles.optionText}>
      <Text style={styles.optionLabel} numberOfLines={2}>
        {label}
      </Text>
      {detail ? <Text style={styles.optionDetail}>{detail}</Text> : null}
    </View>
    {selected ? <Ionicons name="checkmark" size={20} color={C.accent} /> : null}
  </Pressable>
);

/** Small pill choice used for presets. */
export const Chip: React.FC<{ label: string; selected?: boolean; onPress: () => void; accessibilityLabel?: string }> = ({
  label,
  selected,
  onPress,
  accessibilityLabel,
}) => (
  <Pressable
    onPress={onPress}
    style={[styles.chip, selected && styles.chipOn]}
    accessibilityRole="button"
    accessibilityState={{ selected: Boolean(selected) }}
    accessibilityLabel={accessibilityLabel ?? label}
  >
    <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
  </Pressable>
);

/** Minus, value, plus. */
export const Stepper: React.FC<{
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  onReset?: () => void;
  minusLabel: string;
  plusLabel: string;
}> = ({ value, onMinus, onPlus, onReset, minusLabel, plusLabel }) => (
  <View style={styles.stepper}>
    <Pressable onPress={onMinus} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={minusLabel}>
      <Ionicons name="remove" size={20} color={C.fg} />
    </Pressable>
    <Pressable
      onPress={onReset}
      disabled={!onReset}
      style={styles.stepValue}
      accessibilityRole="button"
      accessibilityLabel={onReset ? `Reset, now ${value}` : value}
    >
      <Text style={styles.stepValueText}>{value}</Text>
      {onReset ? <Text style={styles.stepHint}>Tap to reset</Text> : null}
    </Pressable>
    <Pressable onPress={onPlus} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={plusLabel}>
      <Ionicons name="add" size={20} color={C.fg} />
    </Pressable>
  </View>
);

export const sheetStyles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: C.faint, fontSize: 12.5, lineHeight: 18 },
  action: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    backgroundColor: C.s3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: { color: C.fg, fontSize: 14, fontWeight: '600' },
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: C.scrim },
  panel: { position: 'absolute', backgroundColor: C.s1, overflow: 'hidden' },
  bottom: { left: 0, right: 0, bottom: 0, maxHeight: '80%', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  side: { top: 0, bottom: 0, right: 0, width: 380, maxWidth: '60%', borderTopLeftRadius: 28, borderBottomLeftRadius: 28 },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: 10, paddingTop: 12, height: 60 },
  title: { flex: 1, color: C.fg, fontSize: 17, fontWeight: '600' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 18, paddingBottom: 32, gap: 18 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: C.muted, fontSize: 13, fontWeight: '600' },
  sectionValue: { color: C.fg, fontSize: 13, fontFamily: 'monospace' },
  option: {
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: C.s2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionOn: { backgroundColor: C.accentSoft },
  optionText: { flex: 1, gap: 2 },
  optionLabel: { color: C.fg, fontSize: 15, fontWeight: '500' },
  optionDetail: { color: C.muted, fontSize: 12.5, lineHeight: 17 },
  chip: { minWidth: 56, height: 44, borderRadius: 22, paddingHorizontal: 14, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.accent },
  chipText: { color: C.fg, fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: C.accentInk },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  stepValue: { flex: 1, minHeight: 48, borderRadius: 24, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  stepValueText: { color: C.fg, fontSize: 15, fontWeight: '600', fontFamily: 'monospace' },
  stepHint: { color: C.faint, fontSize: 10.5 },
});
