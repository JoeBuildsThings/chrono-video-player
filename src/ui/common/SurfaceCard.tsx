import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { C } from '../tokens';

interface SurfaceCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  heavy?: boolean;
  activeBorder?: boolean;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({ children, style, heavy = false, activeBorder = false }) => (
  <View style={[styles.card, heavy && styles.heavy, activeBorder && styles.active, style]}>{children}</View>
);

const styles = StyleSheet.create({
  card: { backgroundColor: C.s2, borderRadius: 20 },
  heavy: { backgroundColor: C.s3 },
  active: { backgroundColor: C.accentSoft },
});
