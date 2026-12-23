import React, { useMemo, useRef, useState } from 'react';
import { AccessibilityActionEvent, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { C } from '../tokens';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Called live while dragging. */
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** Spoken value, for example "1.25X". */
  accessibilityText?: string;
}

const THUMB = 22;

/** Minimal slider on gesture handler (the project ships no slider package). */
export const Slider: React.FC<SliderProps> = ({ value, min, max, step, onChange, accessibilityLabel, accessibilityText }) => {
  const [width, setWidth] = useState(0);
  const live = useRef({ width, min, max, step, onChange, last: value });
  live.current = { width, min, max, step, onChange, last: live.current.last };

  const gesture = useMemo(() => {
    const emit = (x: number) => {
      const { width: w, min: lo, max: hi, step: st, onChange: cb } = live.current;
      if (w <= 0) return;
      const ratio = Math.max(0, Math.min(1, (x - THUMB / 2) / Math.max(1, w - THUMB)));
      const raw = lo + ratio * (hi - lo);
      const snapped = Math.max(lo, Math.min(hi, Number((Math.round(raw / st) * st).toFixed(4))));
      if (snapped !== live.current.last) {
        live.current.last = snapped;
        cb(snapped);
      }
    };
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(0)
      .activeOffsetX([-4, 4])
      .failOffsetY([-14, 14])
      .onUpdate((e) => emit(e.x))
      // A plain tap never activates the pan: jump to the tapped spot unless it was a scroll.
      .onFinalize((e, success) => {
        if (!success && Math.abs(e.translationY) < 10) emit(e.x);
      });
  }, []);

  const ratio = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  const travel = Math.max(0, width - THUMB);

  const onAction = (e: AccessibilityActionEvent) => {
    const delta = e.nativeEvent.actionName === 'increment' ? step : e.nativeEvent.actionName === 'decrement' ? -step : 0;
    if (delta) onChange(Math.max(min, Math.min(max, Number((value + delta).toFixed(4)))));
  };

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.hit}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: value, text: accessibilityText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
      >
        <View style={styles.track}>
          <View style={[styles.fill, { width: THUMB / 2 + ratio * travel }]} />
        </View>
        <View style={[styles.thumb, { left: ratio * travel }]} />
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  hit: { height: 44, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: C.s3, overflow: 'hidden', marginHorizontal: 0 },
  fill: { height: 6, backgroundColor: C.accent },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: C.accent },
});
