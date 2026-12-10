import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C, T } from '../tokens';

export const ScreenHeader: React.FC<{ title: string; subtitle?: string; trailing?: React.ReactNode }> = ({
  title,
  subtitle,
  trailing,
}) => (
  <View style={styles.row}>
    <View style={{ flex: 1 }}>
      <Text style={T.display} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={[T.meta, { marginTop: 8 }]}>{subtitle}</Text> : null}
    </View>
    {trailing}
  </View>
);

export const SectionTitle: React.FC<{ title: string; trailing?: React.ReactNode }> = ({ title, trailing }) => (
  <View style={styles.section}>
    <Text style={T.title}>{title}</Text>
    {trailing}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
});

export const pillStyles = StyleSheet.create({
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.s2, justifyContent: 'center' },
  chipActive: { backgroundColor: C.fg },
  chipText: { fontSize: 13.5, fontWeight: '500', color: C.muted },
  chipTextActive: { color: C.ink },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  primary: { height: 48, paddingHorizontal: 22, borderRadius: 999, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  primaryText: { color: C.accentInk, fontSize: 15, fontWeight: '700' },
  tonal: { height: 48, paddingHorizontal: 22, borderRadius: 999, backgroundColor: C.s3, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  tonalText: { color: C.fg, fontSize: 15, fontWeight: '600' },
});
