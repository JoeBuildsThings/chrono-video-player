import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

interface SurfaceCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Retained as a drop-in prop for existing screens; light surfaces do not blur. */
  intensity?: number;
  heavy?: boolean;
  activeBorder?: boolean;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({ children, style, heavy = false, activeBorder = false }) => (
  <View style={[styles.card, heavy && styles.heavy, activeBorder && styles.activeBorder, style]}>
    {children}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4EAF2',
    shadowColor: '#101828',
    shadowOpacity: 0.055,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  heavy: {
    backgroundColor: '#FFFFFF',
  },
  activeBorder: {
    borderColor: '#B8CCF8',
  },
});
