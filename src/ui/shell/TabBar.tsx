import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../tokens';

export type TabId = 'library' | 'folders' | 'streams' | 'queue' | 'settings';

const TABS: { id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'library', label: 'Library', icon: 'film-outline', active: 'film' },
  { id: 'folders', label: 'Folders', icon: 'folder-outline', active: 'folder' },
  { id: 'streams', label: 'Streams', icon: 'radio-outline', active: 'radio' },
  { id: 'queue', label: 'Queue', icon: 'list-outline', active: 'list' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', active: 'settings' },
];

export const TAB_BAR_SPACE = 104;

export const TabBar: React.FC<{ tab: TabId; onChange: (t: TabId) => void }> = ({ tab, onChange }) => {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <View style={styles.bar}>
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <Pressable
              key={t.id}
              onPress={() => onChange(t.id)}
              style={styles.item}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
            >
              <View style={[styles.indicator, on && styles.indicatorOn]}>
                <Ionicons name={on ? t.active : t.icon} size={20} color={on ? C.accent : C.muted} />
              </View>
              <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, zIndex: 40 },
  bar: {
    height: 64,
    borderRadius: 32,
    backgroundColor: C.nav,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 20,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  indicator: { height: 32, width: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  indicatorOn: { backgroundColor: C.accentSoft },
  label: { fontSize: 12, fontWeight: '500', color: C.muted },
  labelOn: { color: C.fg },
});
