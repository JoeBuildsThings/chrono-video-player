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

/** Height of the row of tab items, without the bottom safe area inset. */
export const TAB_BAR_HEIGHT = 64;

/** Gap between the top of the tab bar and the minimised mini player. */
export const MINI_PLAYER_GAP = 12;

/**
 * Bottom padding for the scrolling content of every tab. The bar is part of the
 * layout flow (content ends at its top edge), so this only has to keep the last
 * item clear of the minimised mini player: gap 12 + dock 72 + 16 breathing room.
 */
export const TAB_CONTENT_BOTTOM = 100;

/** Full height the bar takes from the bottom edge of the screen, inset included. */
export function useTabBarHeight(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + insets.bottom;
}

/**
 * Bottom navigation pinned to the screen edge. Render it in the normal layout
 * flow below a flex 1 content area: its solid background fills the gesture or
 * button navigation area and the side insets keep the items clear in landscape.
 */
export const TabBar: React.FC<{ tab: TabId; onChange: (t: TabId) => void }> = ({ tab, onChange }) => {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left + 6, paddingRight: insets.right + 6 }]}
    >
      <View style={styles.row}>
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
  bar: {
    backgroundColor: C.nav,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
  },
  row: { height: TAB_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center' },
  item: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 2 },
  indicator: { height: 32, width: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  indicatorOn: { backgroundColor: C.accentSoft },
  label: { fontSize: 12, fontWeight: '500', color: C.muted },
  labelOn: { color: C.fg },
});
