import React from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { C } from '../tokens';

interface GlassPanelProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Kept for call site compatibility. Surfaces are solid; no blur. */
  intensity?: number;
  heavy?: boolean;
  activeBorder?: boolean;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({ children, style, heavy = false, activeBorder = false }) => (
  <View style={[styles.wrapper, heavy && styles.heavy, activeBorder && styles.active, style]}>{children}</View>
);

const styles = StyleSheet.create({
  wrapper: { overflow: 'hidden', borderRadius: 20, backgroundColor: C.s2 },
  heavy: { backgroundColor: C.s3 },
  active: { backgroundColor: C.accentSoft },
});
