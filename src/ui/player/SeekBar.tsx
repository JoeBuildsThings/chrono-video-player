import React, { useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { formatDurationMs, MINUS } from '../../engine/gesture.math';
import { C } from '../tokens';

interface SeekBarProps {
  onSeek: (ms: number) => void;
  /** Any touch on the bar keeps the controls on screen. */
  onInteract?: () => void;
}

const THUMB = 16;

/**
 * Elapsed time, seek bar, total or remaining time. The only player piece that follows
 * the position, so progress ticks re-render this and nothing else in the controls.
 */
export const SeekBar: React.FC<SeekBarProps> = React.memo(({ onSeek, onInteract }) => {
  const { positionMs, durationMs, pointA, pointB } = usePlayerStore(
    useShallow((s) => ({
      positionMs: s.positionMs,
      durationMs: s.durationMs,
      pointA: s.abRepeat.pointAMs,
      pointB: s.abRepeat.pointBMs,
    }))
  );
  const [showRemaining, setShowRemaining] = useState(false);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const live = useRef({ width, durationMs, onSeek, onInteract, scrub: null as number | null });
  live.current = { ...live.current, width, durationMs, onSeek, onInteract };

  const gesture = useMemo(() => {
    const toMs = (x: number) => {
      const { width: w, durationMs: d } = live.current;
      if (w <= 0 || d <= 0) return null;
      return Math.round(Math.max(0, Math.min(1, x / w)) * d);
    };
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(0)
      .activeOffsetX([-3, 3])
      .failOffsetY([-14, 14])
      .onBegin((e) => {
        live.current.onInteract?.();
        const ms = toMs(e.x);
        live.current.scrub = ms;
        setScrubMs(ms);
      })
      .onUpdate((e) => {
        const ms = toMs(e.x);
        live.current.scrub = ms;
        setScrubMs(ms);
      })
      .onFinalize((e, success) => {
        const ms = live.current.scrub;
        live.current.scrub = null;
        setScrubMs(null);
        // A drag, or a plain tap; a vertical scroll that started on the bar does not seek.
        const tap = Math.abs(e.translationX) < 10 && Math.abs(e.translationY) < 10;
        if (ms !== null && (success || tap)) live.current.onSeek(ms);
      });
  }, []);

  const shown = scrubMs ?? positionMs;
  const ratio = durationMs > 0 ? Math.max(0, Math.min(1, shown / durationMs)) : 0;
  const right = showRemaining ? `${MINUS}${formatDurationMs(Math.max(0, durationMs - shown))}` : formatDurationMs(durationMs);
  const toggle = () => setShowRemaining((v) => !v);

  return (
    <View style={styles.row}>
      <Pressable
        onPress={toggle}
        style={styles.timeHit}
        accessibilityRole="button"
        accessibilityLabel={`Elapsed ${formatDurationMs(shown)}. Tap to show ${showRemaining ? 'total' : 'remaining'} time`}
      >
        <Text style={[styles.time, scrubMs !== null && styles.timeScrub]}>{formatDurationMs(shown)}</Text>
      </Pressable>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.barHit}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Seek"
          accessibilityValue={{ min: 0, max: Math.round(durationMs / 1000), now: Math.round(shown / 1000), text: formatDurationMs(shown) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            onSeek(Math.max(0, Math.min(durationMs, positionMs + (e.nativeEvent.actionName === 'increment' ? 10000 : -10000))))
          }
        >
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            {pointA !== null && durationMs > 0 ? (
              <View style={[styles.abMark, { left: `${(pointA / durationMs) * 100}%` }]} />
            ) : null}
            {pointB !== null && durationMs > 0 ? (
              <View style={[styles.abMark, { left: `${(pointB / durationMs) * 100}%` }]} />
            ) : null}
          </View>
          <View style={[styles.thumb, scrubMs !== null && styles.thumbActive, { left: ratio * width - THUMB / 2 }]} />
        </View>
      </GestureDetector>
      <Pressable
        onPress={toggle}
        style={styles.timeHit}
        accessibilityRole="button"
        accessibilityLabel={showRemaining ? 'Remaining time. Tap to show total' : 'Total time. Tap to show remaining'}
      >
        <Text style={styles.time}>{right}</Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timeHit: { minWidth: 56, height: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  time: { color: C.fg, fontSize: 12.5, fontFamily: 'monospace' },
  timeScrub: { color: C.accent },
  barHit: { flex: 1, height: 44, justifyContent: 'center' },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  fill: { height: 5, backgroundColor: C.accent },
  abMark: { position: 'absolute', top: 0, width: 2, height: 5, backgroundColor: C.fg },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: C.accent },
  thumbActive: { transform: [{ scale: 1.3 }] },
});
