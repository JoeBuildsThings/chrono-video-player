import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { usePlayerStore } from '../../store/usePlayerStore';
import { HardwareService } from '../../services/hardware.service';
import {
  calculateHorizontalSeekTarget,
  calculateVerticalSwipeValue,
  DEFAULT_TAP_OPTIONS,
  formatSeekFeedback,
  INITIAL_TAP_STATE,
  resolveTap,
  TapState,
} from '../../engine/gesture.math';
import { C } from '../tokens';
import { percent } from './labels';

interface GestureLayerProps {
  /** Placement, already kept clear of the system gesture insets by the caller. */
  style: StyleProp<ViewStyle>;
  /** Single tap: toggles the controls, or shows the unlock button while locked. */
  onSingleTap: () => void;
  onSeek: (ms: number) => void;
  onTogglePlay: () => void;
}

type Overlay =
  | { kind: 'brightness' | 'volume' | 'zoom'; label: string; pct?: number }
  | { kind: 'seek'; label: string }
  | null;

const HOLD_SPEED = 2;
const MAX_VOLUME = 2;
const OVERLAY_HIDE_MS = 450;

/**
 * Touch surface over the video. One Race decides who owns a touch, so handlers never
 * fight: pinch (two fingers), pan (moves first), hold (still for 450 ms) or tap.
 * Taps run through the pure double tap machine so extra taps keep adding 10 s.
 * Values are read from the store at event time, so the gestures are built once.
 */
export const GestureLayer: React.FC<GestureLayerProps> = ({ style, onSingleTap, onSeek, onTogglePlay }) => {
  const isLocked = usePlayerStore((s) => s.isLocked);
  const brightness = usePlayerStore((s) => s.brightness);

  const [overlay, setOverlay] = useState<Overlay>(null);
  const [tapFeedback, setTapFeedback] = useState<{ side: 'left' | 'right'; totalMs: number } | null>(null);
  const [holding, setHolding] = useState(false);

  const size = useRef({ width: 1, height: 1 });
  const cb = useRef({ onSingleTap, onSeek, onTogglePlay });
  cb.current = { onSingleTap, onSeek, onTogglePlay };

  const tapState = useRef<TapState>({ ...INITIAL_TAP_STATE });
  const timers = useRef<{ single?: ReturnType<typeof setTimeout>; overlay?: ReturnType<typeof setTimeout>; tap?: ReturnType<typeof setTimeout> }>({});
  const drag = useRef({ mode: 'none' as 'none' | 'seek' | 'brightness' | 'volume', startPos: 0, startValue: 0, target: 0 });
  const zoomStart = useRef(1);
  const hold = useRef<{ active: boolean; previous: number }>({ active: false, previous: 1 });

  useEffect(
    () => () => {
      Object.values(timers.current).forEach((t) => t && clearTimeout(t));
      // Never leave the session stuck at the hold speed.
      if (hold.current.active) usePlayerStore.getState().setPlaybackSpeed(hold.current.previous);
    },
    []
  );

  const gesture = useMemo(() => {
    const hideOverlaySoon = () => {
      if (timers.current.overlay) clearTimeout(timers.current.overlay);
      timers.current.overlay = setTimeout(() => setOverlay(null), OVERLAY_HIDE_MS);
    };

    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDuration(260)
      .maxDistance(16)
      .onEnd((e, success) => {
        if (!success) return;
        const store = usePlayerStore.getState();
        if (store.isLocked) {
          cb.current.onSingleTap();
          return;
        }
        const now = Date.now();
        const res = resolveTap(tapState.current, e.x, size.current.width, now);
        tapState.current = res.state;
        const action = res.action;
        if (action.type === 'pendingSingle') {
          if (timers.current.single) clearTimeout(timers.current.single);
          timers.current.single = setTimeout(() => {
            if (tapState.current.lastTapAt === now) cb.current.onSingleTap();
          }, DEFAULT_TAP_OPTIONS.doubleTapMs);
        } else if (action.type === 'togglePlay') {
          if (timers.current.single) clearTimeout(timers.current.single);
          cb.current.onTogglePlay();
        } else {
          if (timers.current.single) clearTimeout(timers.current.single);
          const pos = store.positionMs;
          const max = store.durationMs > 0 ? store.durationMs : pos + Math.abs(action.deltaMs);
          cb.current.onSeek(Math.max(0, Math.min(max, pos + action.deltaMs)));
          setTapFeedback({ side: action.zone === 'left' ? 'left' : 'right', totalMs: Math.abs(action.totalMs) });
          if (timers.current.tap) clearTimeout(timers.current.tap);
          timers.current.tap = setTimeout(() => setTapFeedback(null), DEFAULT_TAP_OPTIONS.streakMs);
        }
      });

    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .minDistance(14)
      .onStart((e) => {
        const s = usePlayerStore.getState();
        const horizontal = Math.abs(e.translationX) > Math.abs(e.translationY) * 1.15;
        const left = e.x < size.current.width / 2;
        drag.current = horizontal
          ? { mode: 'seek', startPos: s.positionMs, startValue: 0, target: s.positionMs }
          : left
          ? { mode: 'brightness', startPos: 0, startValue: s.brightness, target: 0 }
          : { mode: 'volume', startPos: 0, startValue: s.volumeBoost, target: 0 };
      })
      .onUpdate((e) => {
        const s = usePlayerStore.getState();
        const d = drag.current;
        if (d.mode === 'seek') {
          const duration = s.durationMs || 60000;
          const { targetMs, deltaMs } = calculateHorizontalSeekTarget(d.startPos, e.translationX, size.current.width, duration);
          d.target = targetMs;
          setOverlay({ kind: 'seek', label: formatSeekFeedback(deltaMs, targetMs) });
        } else if (d.mode === 'brightness') {
          const v = calculateVerticalSwipeValue(d.startValue, e.translationY, size.current.height, 1);
          s.setBrightness(v);
          void HardwareService.setBrightness(v);
          setOverlay({ kind: 'brightness', label: `Brightness ${percent(v)}`, pct: v * 100 });
        } else if (d.mode === 'volume') {
          const v = calculateVerticalSwipeValue(d.startValue, e.translationY, size.current.height, MAX_VOLUME);
          s.setVolumeBoost(v);
          setOverlay({
            kind: 'volume',
            label: v > 1 ? `Boost ${percent(v)}` : `Volume ${percent(v)}`,
            pct: (v / MAX_VOLUME) * 100,
          });
        }
      })
      .onEnd(() => {
        if (drag.current.mode === 'seek') cb.current.onSeek(drag.current.target);
      })
      .onFinalize(() => {
        drag.current.mode = 'none';
        hideOverlaySoon();
      });

    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        zoomStart.current = usePlayerStore.getState().zoomScale;
      })
      .onUpdate((e) => {
        const s = usePlayerStore.getState();
        s.setZoomScale(zoomStart.current * e.scale);
        setOverlay({ kind: 'zoom', label: `Zoom ${percent(usePlayerStore.getState().zoomScale)}` });
      })
      .onFinalize(hideOverlaySoon);

    // Hold for 2X while pressed, only while playing, like Next Player.
    const holdGesture = Gesture.LongPress()
      .runOnJS(true)
      .minDuration(450)
      .maxDistance(14)
      .onStart(() => {
        const s = usePlayerStore.getState();
        if (!s.isPlaying || hold.current.active) return;
        hold.current = { active: true, previous: s.playbackSpeed };
        s.setPlaybackSpeed(HOLD_SPEED);
        setHolding(true);
      })
      .onFinalize(() => {
        if (!hold.current.active) return;
        usePlayerStore.getState().setPlaybackSpeed(hold.current.previous);
        hold.current.active = false;
        setHolding(false);
      });

    // Lock blocks everything but the tap that reveals the unlock button.
    pan.enabled(!isLocked);
    pinch.enabled(!isLocked);
    holdGesture.enabled(!isLocked);
    return Gesture.Race(pinch, pan, holdGesture, tap);
  }, [isLocked]);

  // Safety: a hold that loses its finger to the lock still restores the speed.
  useEffect(() => {
    if (isLocked && hold.current.active) {
      usePlayerStore.getState().setPlaybackSpeed(hold.current.previous);
      hold.current.active = false;
      setHolding(false);
    }
  }, [isLocked]);

  const onLayout = (e: LayoutChangeEvent) => {
    size.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
  };

  return (
    <>
      {brightness < 0.25 ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${(0.28 - brightness) * 2.4})` }]} />
      ) : null}
      <GestureDetector gesture={gesture}>
        <View style={style} onLayout={onLayout} collapsable={false} />
      </GestureDetector>

      {overlay ? (
        <View style={styles.centre} pointerEvents="none">
          <View style={styles.toast}>
            <Ionicons
              name={
                overlay.kind === 'brightness'
                  ? 'sunny'
                  : overlay.kind === 'volume'
                  ? 'volume-high'
                  : overlay.kind === 'zoom'
                  ? 'expand'
                  : 'time-outline'
              }
              size={20}
              color={C.accent}
            />
            <Text style={styles.toastText}>{overlay.label}</Text>
            {'pct' in overlay && typeof overlay.pct === 'number' ? (
              <View style={styles.meter}>
                <View style={[styles.meterFill, { width: `${Math.min(100, Math.max(0, overlay.pct))}%` }]} />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {tapFeedback ? (
        <View
          pointerEvents="none"
          style={[styles.tapSide, tapFeedback.side === 'left' ? styles.tapLeft : styles.tapRight]}
        >
          <View style={styles.tapBubble}>
            <Ionicons name={tapFeedback.side === 'left' ? 'play-back' : 'play-forward'} size={22} color={C.fg} />
            <Text style={styles.tapText}>{Math.round(tapFeedback.totalMs / 1000)} s</Text>
          </View>
        </View>
      ) : null}

      {holding ? (
        <View pointerEvents="none" style={styles.holdWrap}>
          <View style={styles.holdPill}>
            <Text style={styles.holdText}>2X</Text>
            <Ionicons name="play-forward" size={14} color={C.accentInk} />
          </View>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  toast: {
    backgroundColor: 'rgba(16,18,20,0.92)',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 6,
    minWidth: 150,
  },
  toastText: { color: C.fg, fontSize: 15, fontWeight: '600', fontFamily: 'monospace' },
  meter: { width: 120, height: 4, borderRadius: 2, backgroundColor: C.s3, overflow: 'hidden' },
  meterFill: { height: 4, backgroundColor: C.accent },
  tapSide: { position: 'absolute', top: 0, bottom: 0, width: '35%', alignItems: 'center', justifyContent: 'center' },
  tapLeft: { left: 0 },
  tapRight: { right: 0 },
  tapBubble: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  tapText: { color: C.fg, fontSize: 13, fontWeight: '600', fontFamily: 'monospace' },
  holdWrap: { position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center' },
  holdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: C.accent,
  },
  holdText: { color: C.accentInk, fontSize: 13, fontWeight: '800' },
});
