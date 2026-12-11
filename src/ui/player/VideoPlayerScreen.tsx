import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScaledSize,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import VLCPlayer, { VLCHardwareDecoder } from '@lunarr/vlc-player';
import type { VLCPlayerRef, VLCPlayerTracks, VLCProgressEvent, VLCStateChangeEvent, VLCResizeMode } from '@lunarr/vlc-player';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { HardwareService } from '../../services/hardware.service';
import { SubtitleService } from '../../services/subtitle.service';
import {
  calculateHorizontalSeekTarget,
  calculateVerticalSwipeValue,
  formatDurationMs,
  formatSignedDeltaMs,
} from '../../engine/gesture.math';
import { GlassPanel } from '../common/GlassPanel';
import { VlcControlModal } from './VlcControlModal';
import { THEME } from '../../core/constants/theme';
import { C } from '../tokens';
import { Thumb } from '../common/Thumb';

export const VideoPlayerScreen: React.FC = () => {
  useKeepAwake();

  const videoRef = useRef<VLCPlayerRef | null>(null);
  const [nativeTracks, setNativeTracks] = useState<VLCPlayerTracks | null>(null);
  const nativeSubtitleTrackRef = useRef<number>(-2);
  const lastAbSeekAtRef = useRef(0);
  const lastProgressSavedAtRef = useRef(0);
  const [dimensions, setDimensions] = useState<ScaledSize>(() => Dimensions.get('window'));
  const [isLabOpen, setIsLabOpen] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  const [gestureOverlay, setGestureOverlay] = useState<{
    type: 'brightness' | 'volume' | 'seek' | 'zoom' | null;
    label: string;
    subLabel?: string;
    valuePct?: number;
  }>({ type: null, label: '' });

  const gestureStartRef = useRef({
    brightness: 0.75,
    volume: 1.0,
    positionMs: 0,
    zoom: 1.0,
    side: 'left' as 'left' | 'right',
    mode: 'none' as 'none' | 'vertical' | 'horizontal',
  });

  const {
    activeVideo,
    isMinimized,
    isPlaying,
    positionMs,
    durationMs,
    isBuffering,
    isHudVisible,
    isLocked,
    playbackSpeed,
    volumeBoost,
    isMuted,
    brightness,
    decoderMode,
    aspectRatio,
    zoomScale,
    abRepeat,
    subtitleTracks,
    activeSubtitleId,
    subtitleOffsetMs,
    subtitleFontSize,
    audioOffsetMs,
    sleepTimerRemainingSec,
    isBackgroundAudioEnabled,
    minimizePlayer,
    expandPlayer,
    closePlayer,
    setPlaybackStatus,
    toggleHud,
    toggleLock,
    setPlaybackSpeed,
    setVolumeBoost,
    toggleMute,
    selectSubtitleTrack,
    setBrightness,
    cycleDecoderMode,
    cycleAspectRatio,
    setZoomScale,
    setABPointA,
    setABPointB,
    clearABRepeat,
    tickSleepTimer,
    playNextInQueue,
    playPrevInQueue,
    playlist,
    openVideo,
  } = usePlayerStore();

  const recordPlaybackProgress = useLibraryStore((s) => s.recordPlaybackProgress);

  useEffect(() => {
    const sub = Dimensions.addEventListener(
      'change',
      ({ window }: { window: ScaledSize }) => {
        setDimensions(window);
        setIsLandscape(window.width > window.height);
      }
    );
    HardwareService.getBrightness().then((b) => setBrightness(b));
    return () => {
      sub.remove();
      HardwareService.unlockOrientation();
    };
  }, []);

  useEffect(() => {
    if (sleepTimerRemainingSec === null) return;
    const timer = setInterval(() => {
      const expired = tickSleepTimer();
      if (expired && videoRef.current) {
        videoRef.current.pause();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepTimerRemainingSec]);

  const activeSubtitleCue = useMemo(() => {
    if (!activeSubtitleId) return null;
    const track = subtitleTracks.find((t) => t.id === activeSubtitleId);
    if (!track) return null;
    return SubtitleService.findActiveCue(track.cues, positionMs, subtitleOffsetMs);
  }, [activeSubtitleId, subtitleTracks, positionMs, subtitleOffsetMs]);

  const seekToMs = async (targetMs: number) => {
    if (!videoRef.current) return;
    const clamped = Math.max(0, Math.min(durationMs || targetMs, targetMs));
    setPlaybackStatus({ positionMs: clamped });
    try {
      videoRef.current.seek(clamped / 1000);
    } catch {
      return;
    }
  };

  const togglePlayPause = async () => {
    if (!videoRef.current) return;
    try {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
    } catch {
      return;
    }
  };

  const handleToggleOrientation = async () => {
    if (isLandscape) {
      await HardwareService.lockPortrait();
      setIsLandscape(false);
    } else {
      await HardwareService.lockLandscape();
      setIsLandscape(true);
    }
  };

  const saveCurrentProgress = async () => {
    if (activeVideo && positionMs > 1000) {
      await recordPlaybackProgress({
        videoId: activeVideo.id,
        uri: activeVideo.uri,
        title: activeVideo.title,
        lastPositionMs: positionMs,
        durationMs: durationMs || activeVideo.duration,
        updatedAt: Date.now(),
        playbackSpeed,
        subtitleOffsetMs,
        audioOffsetMs,
      });
    }
  };

  const handleMinimizeToPip = async () => {
    await saveCurrentProgress();
    await HardwareService.lockPortrait();
    setIsLandscape(false);
    minimizePlayer();
  };

  const handleExitPlayer = async () => {
    await saveCurrentProgress();
    await HardwareService.unlockOrientation();
    closePlayer();
  };

  const onVlcLoad = (event: VLCProgressEvent) => {
    const totalDur = Math.max(0, Math.round(event.duration * 1000));
    const resumeMs = positionMs;
    setPlaybackStatus({ durationMs: totalDur, isBuffering: false });

    if (resumeMs > 1000 && (totalDur === 0 || resumeMs < totalDur - 5000)) {
      videoRef.current?.seek(resumeMs / 1000);
    } else if (resumeMs > 0) {
      setPlaybackStatus({ positionMs: 0 });
    }

    videoRef.current?.getTracks();
  };

  const onVlcProgress = (event: VLCProgressEvent) => {
    const currentPos = Math.max(0, Math.round(event.currentTime * 1000));
    const totalDur = Math.max(0, Math.round(event.duration * 1000)) || durationMs;

    if (
      abRepeat.enabled &&
      abRepeat.pointAMs !== null &&
      abRepeat.pointBMs !== null &&
      currentPos >= abRepeat.pointBMs
    ) {
      if (Date.now() - lastAbSeekAtRef.current > 500) {
        lastAbSeekAtRef.current = Date.now();
        videoRef.current?.seek(abRepeat.pointAMs / 1000);
        setPlaybackStatus({ positionMs: abRepeat.pointAMs, durationMs: totalDur });
      }
      return;
    }

    setPlaybackStatus({ positionMs: currentPos, durationMs: totalDur });

    if (activeVideo && currentPos > 1000 && Date.now() - lastProgressSavedAtRef.current >= 5000) {
      lastProgressSavedAtRef.current = Date.now();
      void recordPlaybackProgress({
        videoId: activeVideo.id,
        uri: activeVideo.uri,
        title: activeVideo.title,
        lastPositionMs: currentPos,
        durationMs: totalDur || activeVideo.duration,
        updatedAt: Date.now(),
        playbackSpeed,
        subtitleOffsetMs,
        audioOffsetMs,
      });
    }
  };

  const onVlcEnd = (_event?: VLCStateChangeEvent) => {
    const next = playNextInQueue();
    if (!next) {
      setPlaybackStatus({ isPlaying: false, isBuffering: false, positionMs: durationMs });
      void saveCurrentProgress();
    }
  };

  const onVlcError = (event: VLCStateChangeEvent) => {
    const reason = event?.type ? String(event.type) : 'unknown error';
    setPlaybackError('VLC could not play this media (' + reason + '). Try another file or stream.');
    setPlaybackStatus({ isBuffering: false, isPlaying: false });
  };

  const onVlcTracks = (tracks: VLCPlayerTracks) => {
    setNativeTracks(tracks);
    if (activeSubtitleId !== null) {
      if (tracks.subtitleIndex >= 0) nativeSubtitleTrackRef.current = tracks.subtitleIndex;
      videoRef.current?.selectSubtitleTrack(-1);
    } else {
      nativeSubtitleTrackRef.current = tracks.subtitleIndex;
    }
  };

  const handleSelectNativeSubtitle = (trackId: number) => {
    nativeSubtitleTrackRef.current = trackId;
    selectSubtitleTrack(null);
    videoRef.current?.selectSubtitleTrack(trackId);
  };

  useEffect(() => {
    if (activeSubtitleId !== null) {
      videoRef.current?.selectSubtitleTrack(-1);
    } else if (nativeSubtitleTrackRef.current !== -2) {
      videoRef.current?.selectSubtitleTrack(nativeSubtitleTrackRef.current);
    }
  }, [activeSubtitleId]);

  const nowPlayingMetadata = useMemo(() => {
    if (!activeVideo) return undefined;
    return { title: activeVideo.title, album: 'Chrono Player' };
  }, [activeVideo?.title]);

  const vlcSource = useMemo(() => {
    if (!activeVideo) return undefined;
    // HW+ decodes and renders on the GPU, HW decodes in hardware only, SW is software.
    const hwDecoderEnabled =
      decoderMode === 'SW'
        ? VLCHardwareDecoder.Disabled
        : decoderMode === 'HW'
        ? VLCHardwareDecoder.DecodeOnly
        : VLCHardwareDecoder.Full;

    return {
      uri: activeVideo.uri,
      isNetwork: Boolean(activeVideo.isNetworkStream),
      hwDecoderEnabled,
      mediaOptions: [
        ':audio-time-stretch',
        ':subsdec-encoding=UTF-8',
        ...(activeVideo.isNetworkStream ? [':network-caching=3000'] : []),
        ...(activeVideo.extraMediaOptions ?? []),
      ],
    };
  }, [activeVideo?.uri, activeVideo?.isNetworkStream, activeVideo?.extraMediaOptions, decoderMode]);

  const panGesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(!isLocked && !isMinimized)
    .minDistance(12)
    .onBegin((e) => {
      gestureStartRef.current = {
        brightness,
        volume: volumeBoost,
        positionMs,
        zoom: zoomScale,
        side: e.x < dimensions.width / 2 ? 'left' : 'right',
        mode: 'none',
      };
    })
    .onUpdate((e) => {
      if (gestureStartRef.current.mode === 'none') {
        gestureStartRef.current.mode =
          Math.abs(e.translationX) > Math.abs(e.translationY) * 1.15
            ? 'horizontal'
            : 'vertical';
      }

      if (gestureStartRef.current.mode === 'horizontal') {
        const { targetMs, deltaMs } = calculateHorizontalSeekTarget(
          gestureStartRef.current.positionMs,
          e.translationX,
          dimensions.width,
          durationMs || 60000
        );
        setGestureOverlay({
          type: 'seek',
          label: formatDurationMs(targetMs),
          subLabel: `${formatSignedDeltaMs(deltaMs)} • [${decoderMode}]`,
          valuePct: durationMs > 0 ? Math.round((targetMs / durationMs) * 100) : 0,
        });
      } else {
        if (gestureStartRef.current.side === 'left') {
          const nextBright = calculateVerticalSwipeValue(
            gestureStartRef.current.brightness,
            e.translationY,
            dimensions.height,
            1.0
          );
          setBrightness(nextBright);
          HardwareService.setBrightness(nextBright);
          setGestureOverlay({
            type: 'brightness',
            label: `Brightness ${Math.round(nextBright * 100)}%`,
            valuePct: Math.round(nextBright * 100),
          });
        } else {
          const nextVol = calculateVerticalSwipeValue(
            gestureStartRef.current.volume,
            e.translationY,
            dimensions.height,
            2.0
          );
          setVolumeBoost(nextVol);
          setGestureOverlay({
            type: 'volume',
            label:
              nextVol > 1.0
                ? `VLC Boost ${Math.round(nextVol * 100)}%`
                : `Volume ${Math.round(nextVol * 100)}%`,
            subLabel: nextVol > 1.0 ? 'Pre-Amp Overdrive Active' : undefined,
            valuePct: Math.round((nextVol / 2.0) * 100),
          });
        }
      }
    })
    .onEnd((e) => {
      if (gestureStartRef.current.mode === 'horizontal') {
        const { targetMs } = calculateHorizontalSeekTarget(
          gestureStartRef.current.positionMs,
          e.translationX,
          dimensions.width,
          durationMs || 60000
        );
        seekToMs(targetMs);
      }
      setTimeout(() => setGestureOverlay({ type: null, label: '' }), 350);
    });

  const pinchGesture = Gesture.Pinch()
    .runOnJS(true)
    .enabled(!isLocked && !isMinimized)
    .onBegin(() => {
      gestureStartRef.current.zoom = zoomScale;
    })
    .onUpdate((e) => {
      const nextZoom = Math.max(
        0.5,
        Math.min(2.2, Number((gestureStartRef.current.zoom * e.scale).toFixed(2)))
      );
      setZoomScale(nextZoom);
      setGestureOverlay({
        type: 'zoom',
        label: `Zoom ${Math.round(nextZoom * 100)}%`,
        subLabel: `Aspect: ${aspectRatio}`,
      });
    })
    .onEnd(() => {
      setTimeout(() => setGestureOverlay({ type: null, label: '' }), 400);
    });

  const doubleTapGesture = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(2)
    .enabled(!isLocked && !isMinimized)
    .onEnd((e) => {
      const third = dimensions.width / 3;
      if (e.x < third) {
        const target = Math.max(0, positionMs - 10000);
        seekToMs(target);
        setGestureOverlay({ type: 'seek', label: '-10s Rewind' });
      } else if (e.x > third * 2) {
        const target = Math.min(durationMs, positionMs + 10000);
        seekToMs(target);
        setGestureOverlay({ type: 'seek', label: '+10s Fast-Forward' });
      } else {
        togglePlayPause();
      }
      setTimeout(() => setGestureOverlay({ type: null, label: '' }), 550);
    });

  const singleTapGesture = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(1)
    .enabled(!isMinimized)
    .onEnd(() => {
      toggleHud();
    });

  const composedGesture = Gesture.Simultaneous(
    pinchGesture,
    panGesture,
    Gesture.Exclusive(doubleTapGesture, singleTapGesture)
  );

  const handleSubtitleJump = (direction: 'prev' | 'next') => {
    if (!activeSubtitleId) return;
    const track = subtitleTracks.find((t) => t.id === activeSubtitleId);
    if (!track) return;
    const target = SubtitleService.findAdjacentCueTimestamp(track.cues, positionMs, direction);
    if (target !== null) {
      seekToMs(target);
    }
  };

  if (!activeVideo) return null;

  const resizeModeMap: Record<string, VLCResizeMode> = {
    FIT: 'contain',
    FILL: 'cover',
    STRETCH: 'stretch',
    '16:9': 'contain',
    '4:3': 'contain',
  };

  const progressRatio = durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;

  if (isMinimized) {
    return (
      <View style={styles.miniDockWrapper} pointerEvents="box-none">
        <GlassPanel style={styles.miniDockCard} intensity={55} heavy activeBorder>
          <TouchableOpacity
            style={styles.miniVideoPreview}
            activeOpacity={0.9}
            onPress={expandPlayer}
            accessibilityRole="button"
            accessibilityLabel="Expand player"
          >
            <VLCPlayer
              ref={videoRef}
              source={vlcSource}
              style={styles.videoElement}
              resizeMode="cover"
              autoplay={isPlaying}
              paused={!isPlaying}
              rate={playbackSpeed}
              volume={Math.round(Math.max(0, Math.min(2, volumeBoost)) * 100)}
              muted={isMuted}
              continueAudioInBackground={isBackgroundAudioEnabled}
              showNowPlaying
              nowPlayingMetadata={nowPlayingMetadata}
              progressUpdateInterval={500}
              onLoad={onVlcLoad}
              onProgress={onVlcProgress}
              onPlaying={() => setPlaybackStatus({ isPlaying: true, isBuffering: false })}
              onPaused={() => setPlaybackStatus({ isPlaying: false, isBuffering: false })}
              onBuffer={() => setPlaybackStatus({ isBuffering: true })}
              onEnd={onVlcEnd}
              onRequestNext={() => { playNextInQueue(); }}
              onRequestPrevious={() => { playPrevInQueue(); }}
              onError={onVlcError}
              onTracks={onVlcTracks}
            />
            <View style={styles.miniExpandBadge}>
              <Ionicons name="expand-outline" size={12} color={THEME.colors.textPrimary} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniMetaBox}
            onPress={expandPlayer}
            accessibilityRole="button"
            accessibilityLabel={`Expand player, ${activeVideo.title}`}
          >
            <Text style={styles.miniTitle} numberOfLines={1}>
              {activeVideo.title}
            </Text>
            <Text style={styles.miniTime}>
              {formatDurationMs(positionMs)} / {formatDurationMs(durationMs)} • {decoderMode}
            </Text>
            <View style={styles.miniProgressTrack}>
              <View style={[styles.miniProgressFill, { width: `${progressRatio * 100}%` }]} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniIconBtn}
            hitSlop={6}
            onPress={togglePlayPause}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            accessibilityState={{ selected: isPlaying }}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={20}
              color={THEME.colors.accentCyan}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniIconBtn}
            hitSlop={6}
            onPress={handleExitPlayer}
            accessibilityRole="button"
            accessibilityLabel="Close player"
          >
            <Ionicons name="close" size={20} color={THEME.colors.textSecondary} />
          </TouchableOpacity>
        </GlassPanel>
      </View>
    );
  }

  const landscape = dimensions.width > dimensions.height;
  const hudOn = isHudVisible && !isLocked;
  const upNext = (() => {
    const idx = playlist.findIndex((v) => v.id === activeVideo.id);
    return idx >= 0 ? playlist.slice(idx + 1, idx + 6) : [];
  })();

  const seekFromTouch = (x: number) => {
    if (trackWidth <= 0 || durationMs <= 0) return;
    const ratio = Math.max(0, Math.min(1, x / trackWidth));
    seekToMs(Math.round(ratio * durationMs));
  };

  const videoSurface = (
    <GestureDetector gesture={composedGesture}>
      <View style={styles.viewportWrapper}>
        <View
          style={[
            styles.videoTransformBox,
            {
              transform: [{ scale: zoomScale }],
              aspectRatio: aspectRatio === '16:9' ? 16 / 9 : aspectRatio === '4:3' ? 4 / 3 : undefined,
            },
          ]}
        >
          <VLCPlayer
            ref={videoRef}
            source={vlcSource}
            style={styles.videoElement}
            resizeMode={resizeModeMap[aspectRatio] || 'contain'}
            autoAspectRatio={aspectRatio === 'FIT'}
            videoAspectRatio={aspectRatio === '16:9' || aspectRatio === '4:3' ? aspectRatio : undefined}
            autoplay={isPlaying}
            paused={!isPlaying}
            rate={playbackSpeed}
            volume={Math.round(Math.max(0, Math.min(2, volumeBoost)) * 100)}
            muted={isMuted}
            continueAudioInBackground={isBackgroundAudioEnabled}
            showNowPlaying
            nowPlayingMetadata={nowPlayingMetadata}
            progressUpdateInterval={250}
            onLoad={onVlcLoad}
            onProgress={onVlcProgress}
            onPlaying={() => setPlaybackStatus({ isPlaying: true, isBuffering: false })}
            onPaused={() => setPlaybackStatus({ isPlaying: false, isBuffering: false })}
            onBuffer={() => setPlaybackStatus({ isBuffering: true })}
            onEnd={onVlcEnd}
            onRequestNext={() => {
              playNextInQueue();
            }}
            onRequestPrevious={() => {
              playPrevInQueue();
            }}
            onError={onVlcError}
            onTracks={onVlcTracks}
          />
        </View>

        {brightness < 0.25 && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${(0.28 - brightness) * 2.4})` }]}
          />
        )}

        {hudOn && <View pointerEvents="none" style={[StyleSheet.absoluteFill, ps.scrim]} />}

        {isBuffering && !hudOn && (
          <View style={styles.centerHudIndicator} pointerEvents="none">
            <ActivityIndicator size="large" color={C.accent} />
          </View>
        )}

        {gestureOverlay.type && (
          <View style={styles.centerHudIndicator} pointerEvents="none">
            <View style={ps.toast}>
              <Ionicons
                name={
                  gestureOverlay.type === 'brightness'
                    ? 'sunny'
                    : gestureOverlay.type === 'volume'
                    ? 'volume-high'
                    : gestureOverlay.type === 'zoom'
                    ? 'expand'
                    : 'time'
                }
                size={20}
                color={C.accent}
              />
              <Text style={ps.toastText}>{gestureOverlay.label}</Text>
              {typeof gestureOverlay.valuePct === 'number' && (
                <View style={ps.toastTrack}>
                  <View style={[ps.toastFill, { width: `${Math.min(100, gestureOverlay.valuePct)}%` }]} />
                </View>
              )}
            </View>
          </View>
        )}
      </View>
    </GestureDetector>
  );

  const topButtons = (
    <View style={ps.topRow} pointerEvents="box-none">
      <TouchableOpacity
        style={ps.round}
        hitSlop={3}
        onPress={handleMinimizeToPip}
        accessibilityRole="button"
        accessibilityLabel="Minimise player"
      >
        <Ionicons name="chevron-down" size={22} color={C.fg} />
      </TouchableOpacity>
      {landscape && (
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text style={ps.titleSmall} numberOfLines={1}>
            {activeVideo.title}
          </Text>
          <Text style={ps.metaSmall} numberOfLines={1}>
            {activeVideo.folderName} · {decoderMode}
          </Text>
        </View>
      )}
      {!landscape && <View style={{ flex: 1 }} />}
      <TouchableOpacity
        style={ps.decoder}
        hitSlop={{ top: 3, bottom: 3 }}
        onPress={cycleDecoderMode}
        accessibilityRole="button"
        accessibilityLabel={`Decoder mode ${decoderMode}, tap to change`}
      >
        <Ionicons name="hardware-chip-outline" size={16} color={C.accent} />
        <Text style={ps.decoderText}>{decoderMode}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.round}
        hitSlop={3}
        onPress={handleToggleOrientation}
        accessibilityRole="button"
        accessibilityLabel="Rotate screen"
      >
        <Ionicons name={landscape ? 'phone-portrait-outline' : 'phone-landscape-outline'} size={19} color={C.fg} />
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.round}
        hitSlop={3}
        onPress={handleExitPlayer}
        accessibilityRole="button"
        accessibilityLabel="Close player"
      >
        <Ionicons name="close" size={21} color={C.fg} />
      </TouchableOpacity>
    </View>
  );

  const centerTransport = (
    <View style={ps.center} pointerEvents="box-none">
      <TouchableOpacity
        style={ps.skip}
        onPress={() => seekToMs(Math.max(0, positionMs - 10000))}
        accessibilityRole="button"
        accessibilityLabel="Back 10 seconds"
      >
        <Ionicons name="play-back" size={24} color="#FFFFFF" />
        <Text style={ps.skipText}>10</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.play}
        onPress={togglePlayPause}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        accessibilityState={{ selected: isPlaying }}
      >
        {isBuffering ? (
          <ActivityIndicator color={C.accentInk} />
        ) : (
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={32} color={C.accentInk} style={!isPlaying && { marginLeft: 4 }} />
        )}
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.skip}
        onPress={() => seekToMs(Math.min(durationMs, positionMs + 10000))}
        accessibilityRole="button"
        accessibilityLabel="Forward 10 seconds"
      >
        <Ionicons name="play-forward" size={24} color="#FFFFFF" />
        <Text style={ps.skipText}>10</Text>
      </TouchableOpacity>
    </View>
  );

  const scrubber = (
    <View>
      <Pressable
        style={ps.trackHit}
        hitSlop={{ top: 10, bottom: 10 }}
        accessibilityRole="button"
        accessibilityLabel="Seek bar"
        accessibilityValue={{ text: `${formatDurationMs(positionMs)} of ${formatDurationMs(durationMs)}` }}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        onPress={(e) => seekFromTouch(e.nativeEvent.locationX)}
      >
        <View style={ps.track}>
          <View style={[ps.fill, { width: `${progressRatio * 100}%` }]} />
          {abRepeat.pointAMs !== null && durationMs > 0 && (
            <View style={[ps.abMark, { left: `${(abRepeat.pointAMs / durationMs) * 100}%` }]} />
          )}
          {abRepeat.pointBMs !== null && durationMs > 0 && (
            <View style={[ps.abMark, { left: `${(abRepeat.pointBMs / durationMs) * 100}%` }]} />
          )}
        </View>
        <View style={[ps.thumb, { left: `${progressRatio * 100}%` }]} />
      </Pressable>
      <View style={ps.times}>
        <Text style={ps.time}>{formatDurationMs(positionMs)}</Text>
        <Text style={ps.time}>-{formatDurationMs(Math.max(0, durationMs - positionMs))}</Text>
      </View>
    </View>
  );

  const abLabel =
    abRepeat.pointAMs === null ? 'A-B' : abRepeat.pointBMs === null ? 'Set B' : 'Loop on';

  const chips = (
    <View style={[ps.chips, landscape && { flexWrap: 'nowrap' }]}>
      <TouchableOpacity
        style={ps.chip}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={toggleLock}
        accessibilityRole="button"
        accessibilityLabel="Lock controls"
        accessibilityState={{ selected: isLocked }}
      >
        <Ionicons name="lock-closed-outline" size={15} color={C.fg} />
        <Text style={ps.chipText}>Lock</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[ps.chip, playbackSpeed !== 1 && ps.chipOn]}
        hitSlop={{ top: 4, bottom: 4 }}
        accessibilityRole="button"
        accessibilityLabel={`Playback speed ${playbackSpeed} times, tap to change`}
        accessibilityState={{ selected: playbackSpeed !== 1 }}
        onPress={() => setPlaybackSpeed(playbackSpeed >= 3 ? 0.5 : Number((playbackSpeed + 0.25).toFixed(2)))}
      >
        <Ionicons name="speedometer-outline" size={15} color={playbackSpeed !== 1 ? C.accentInk : C.fg} />
        <Text style={[ps.chipText, playbackSpeed !== 1 && ps.chipTextOn]}>{playbackSpeed}x</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[ps.chip, abRepeat.pointAMs !== null && ps.chipOn]}
        hitSlop={{ top: 4, bottom: 4 }}
        accessibilityRole="button"
        accessibilityLabel={
          abRepeat.pointAMs === null
            ? 'A to B repeat, set start'
            : abRepeat.pointBMs === null
              ? 'A to B repeat, set end'
              : 'A to B repeat, on'
        }
        accessibilityState={{ selected: abRepeat.pointAMs !== null }}
        onPress={() => {
          if (abRepeat.pointAMs === null) setABPointA(positionMs);
          else if (abRepeat.pointBMs === null) setABPointB(positionMs);
          else clearABRepeat();
        }}
      >
        <Ionicons name="repeat" size={15} color={abRepeat.pointAMs !== null ? C.accentInk : C.fg} />
        <Text style={[ps.chipText, abRepeat.pointAMs !== null && ps.chipTextOn]}>{abLabel}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.chip}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={cycleAspectRatio}
        accessibilityRole="button"
        accessibilityLabel={`Aspect ratio ${aspectRatio}, tap to change`}
      >
        <Ionicons name="expand-outline" size={15} color={C.fg} />
        <Text style={ps.chipText}>{aspectRatio === 'FIT' ? 'Fit' : aspectRatio === 'FILL' ? 'Fill' : aspectRatio === 'STRETCH' ? 'Stretch' : aspectRatio}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={ps.chip}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={() => setIsLabOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Open tracks and equaliser"
      >
        <Ionicons name="options-outline" size={15} color={C.fg} />
        <Text style={ps.chipText}>Tracks & EQ</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[ps.chip, isMuted && ps.chipOn]}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={toggleMute}
        accessibilityRole="button"
        accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
        accessibilityState={{ selected: isMuted }}
      >
        <Ionicons name={isMuted ? 'volume-mute' : 'volume-high-outline'} size={15} color={isMuted ? C.accentInk : C.fg} />
        <Text style={[ps.chipText, isMuted && ps.chipTextOn]}>{isMuted ? 'Muted' : 'Sound'}</Text>
      </TouchableOpacity>
    </View>
  );

  const subtitleOverlay = activeSubtitleCue ? (
    <View style={[ps.subWrap, landscape && hudOn && { bottom: 150 }]} pointerEvents="box-none">
      <View style={ps.subPill}>
        <TouchableOpacity
          onPress={() => handleSubtitleJump('prev')}
          hitSlop={18}
          accessibilityRole="button"
          accessibilityLabel="Previous subtitle"
        >
          <Ionicons name="play-skip-back" size={12} color={C.muted} />
        </TouchableOpacity>
        <Text style={[ps.subText, { fontSize: landscape ? subtitleFontSize : Math.min(subtitleFontSize, 15) }]}>
          {activeSubtitleCue.text}
        </Text>
        <TouchableOpacity
          onPress={() => handleSubtitleJump('next')}
          hitSlop={18}
          accessibilityRole="button"
          accessibilityLabel="Next subtitle"
        >
          <Ionicons name="play-skip-forward" size={12} color={C.muted} />
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  const errorBanner = playbackError ? (
    <View style={ps.errorWrap}>
      <View style={ps.errorCard}>
        <Ionicons name="warning-outline" size={20} color={C.danger} />
        <Text style={ps.errorText} numberOfLines={3}>
          {playbackError}
        </Text>
        <TouchableOpacity
          style={ps.errorBtn}
          hitSlop={{ top: 6, bottom: 6 }}
          accessibilityRole="button"
          accessibilityLabel={`Try ${decoderMode === 'HW+' ? 'HW' : decoderMode === 'HW' ? 'SW' : 'HW+'} decoder`}
          onPress={() => {
            setPlaybackError(null);
            cycleDecoderMode();
          }}
        >
          <Text style={ps.errorBtnText}>Try {decoderMode === 'HW+' ? 'HW' : decoderMode === 'HW' ? 'SW' : 'HW+'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  const lockedOverlay =
    isHudVisible && isLocked ? (
      <View style={styles.lockedOverlay} pointerEvents="box-none">
        <TouchableOpacity
          style={ps.unlock}
          hitSlop={{ top: 2, bottom: 2 }}
          onPress={toggleLock}
          accessibilityRole="button"
          accessibilityLabel="Unlock controls"
        >
          <Ionicons name="lock-open-outline" size={18} color={C.accentInk} />
          <Text style={ps.unlockText}>Unlock</Text>
        </TouchableOpacity>
      </View>
    ) : null;

  const modal = (
    <VlcControlModal
      visible={isLabOpen}
      onClose={() => setIsLabOpen(false)}
      playerRef={videoRef}
      nativeTracks={nativeTracks}
      onSelectNativeSubtitle={handleSelectNativeSubtitle}
    />
  );

  if (landscape) {
    return (
      <View style={styles.fullScreenOverlay}>
        {videoSurface}
        {subtitleOverlay}
        {hudOn && (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View style={ps.landTop} pointerEvents="box-none">
              {topButtons}
            </View>
            {centerTransport}
            <View style={ps.landBottom} pointerEvents="box-none">
              {scrubber}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {chips}
              </ScrollView>
            </View>
          </View>
        )}
        {lockedOverlay}
        {errorBanner}
        {modal}
      </View>
    );
  }

  const videoHeight = Math.round((dimensions.width * 9) / 16);
  return (
    <View style={[styles.fullScreenOverlay, { justifyContent: 'flex-start' }]}>
      <View style={{ height: 56 }}>{!isLocked && topButtons}</View>
      <View style={{ width: dimensions.width, height: videoHeight, backgroundColor: '#000' }}>
        {videoSurface}
        {hudOn && centerTransport}
        {subtitleOverlay}
        {lockedOverlay}
      </View>
      {!isLocked && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={ps.panel}>
          <Text style={ps.title} numberOfLines={2}>
            {activeVideo.title}
          </Text>
          <Text style={ps.meta} numberOfLines={1}>
            {activeVideo.folderName} · {decoderMode}
            {volumeBoost > 1 ? ` · Boost ${Math.round(volumeBoost * 100)}%` : ''}
          </Text>
          <View style={{ height: 18 }} />
          {scrubber}
          <View style={{ height: 14 }} />
          {chips}
          {upNext.length > 0 && (
            <View style={{ marginTop: 28 }}>
              <Text style={ps.section}>Up next</Text>
              {upNext.map((v) => (
                <TouchableOpacity
                  key={v.id}
                  style={ps.next}
                  onPress={() => openVideo(v, playlist, 0)}
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${v.title}`}
                >
                  <Thumb uri={v.uri} remote={v.thumbnail} style={ps.nextThumb} radius={12} />
                  <View style={{ flex: 1 }}>
                    <Text style={ps.nextTitle} numberOfLines={2}>
                      {v.title}
                    </Text>
                    <Text style={ps.metaSmall}>{v.folderName}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      )}
      {errorBanner}
      {modal}
    </View>
  );
};

const ps = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.38)' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 56 },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  decoder: { height: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: C.s2, flexDirection: 'row', alignItems: 'center', gap: 6 },
  decoderText: { color: C.fg, fontSize: 12, fontWeight: '700', fontFamily: 'monospace' },
  titleSmall: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  metaSmall: { color: C.muted, fontSize: 12, fontFamily: 'monospace', marginTop: 2 },
  center: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 40,
  },
  play: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  skip: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'monospace', marginTop: -2 },
  trackHit: { height: 28, justifyContent: 'center' },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { height: 5, backgroundColor: C.accent },
  thumb: { position: 'absolute', width: 16, height: 16, borderRadius: 8, marginLeft: -8, backgroundColor: C.accent },
  abMark: { position: 'absolute', top: 0, width: 2, height: 5, backgroundColor: '#FFFFFF' },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: C.muted, fontSize: 12, fontFamily: 'monospace' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 40, paddingHorizontal: 15, borderRadius: 20, backgroundColor: C.s2, flexDirection: 'row', alignItems: 'center', gap: 7 },
  chipOn: { backgroundColor: C.accent },
  chipText: { color: C.fg, fontSize: 13.5, fontWeight: '500' },
  chipTextOn: { color: C.accentInk },
  panel: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  title: { color: C.fg, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, lineHeight: 27 },
  meta: { color: C.muted, fontSize: 12.5, fontFamily: 'monospace', marginTop: 6 },
  section: { color: C.fg, fontSize: 17, fontWeight: '600', marginBottom: 10 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 7 },
  nextThumb: { width: 112, aspectRatio: 16 / 9 },
  nextTitle: { color: C.fg, fontSize: 14.5, fontWeight: '500', lineHeight: 19 },
  landTop: { position: 'absolute', top: 8, left: 8, right: 8 },
  landBottom: { position: 'absolute', left: 24, right: 24, bottom: 16, gap: 8 },
  subWrap: { position: 'absolute', left: 12, right: 12, bottom: 12, alignItems: 'center' },
  subPill: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(0,0,0,0.72)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '100%' },
  subText: { color: '#FFFFFF', fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  toast: { backgroundColor: 'rgba(16,18,20,0.92)', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, alignItems: 'center', gap: 6, minWidth: 150 },
  toastText: { color: C.fg, fontSize: 14, fontWeight: '600', fontFamily: 'monospace' },
  toastTrack: { width: 120, height: 4, borderRadius: 2, backgroundColor: C.s3, overflow: 'hidden' },
  toastFill: { height: 4, backgroundColor: C.accent },
  errorWrap: { position: 'absolute', left: 16, right: 16, top: 72 },
  errorCard: { backgroundColor: C.s2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorText: { color: C.fg, fontSize: 13, flex: 1 },
  errorBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.accent, justifyContent: 'center' },
  errorBtnText: { color: C.accentInk, fontSize: 13, fontWeight: '700' },
  unlock: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.accent },
  unlockText: { color: C.accentInk, fontSize: 14, fontWeight: '700' },
});

const styles = StyleSheet.create({
  fullScreenOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000000',
    zIndex: 50,
  },
  viewportWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  videoTransformBox: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoElement: {
    width: '100%',
    height: '100%',
  },
  centerHudIndicator: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bufferingText: {
    color: THEME.colors.accentCyan,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  gestureToast: {
    paddingHorizontal: THEME.spacing.xl,
    paddingVertical: THEME.spacing.md,
    alignItems: 'center',
    minWidth: 170,
    gap: 4,
  },
  gestureMainText: {
    color: THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: THEME.typography.monoFamily,
  },
  gestureSubText: {
    color: THEME.colors.accentCyan,
    fontSize: 12,
    fontWeight: '700',
  },
  gestureMeterTrack: {
    width: 130,
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
  },
  gestureMeterFill: {
    height: '100%',
  },
  subtitleContainer: {
    position: 'absolute',
    bottom: 145,
    left: 24,
    right: 24,
    alignItems: 'center',
  },
  subtitlePill: {
    paddingHorizontal: THEME.spacing.md,
    paddingVertical: 8,
  },
  subtitleControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subtitleText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  errorBanner: {
    position: 'absolute',
    top: 85,
    left: 20,
    right: 20,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: THEME.spacing.md,
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: THEME.colors.textPrimary,
    fontSize: 12,
  },
  errorSwitchBtn: {
    backgroundColor: THEME.colors.accentCobalt,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: THEME.radius.sm,
  },
  errorSwitchText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  lockedOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    padding: 28,
  },
  unlockFloatingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.glassSurfaceHeavy,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: THEME.radius.pill,
    borderWidth: 1,
    borderColor: THEME.colors.accentCyan,
  },
  unlockText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  hudContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    padding: THEME.spacing.md,
  },
  topHudBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: THEME.spacing.md,
    paddingVertical: 10,
    gap: 8,
    marginTop: 18,
  },
  titleBlock: {
    flex: 1,
  },
  videoHeaderTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  videoHeaderSub: {
    color: THEME.colors.accentCyan,
    fontSize: 12,
    fontFamily: THEME.typography.monoFamily,
  },
  decoderChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: THEME.radius.sm,
    backgroundColor: THEME.colors.accentCobalt,
    borderWidth: 1,
    borderColor: THEME.colors.accentCyan,
  },
  decoderChipText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  hudIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomHudBar: {
    padding: THEME.spacing.md,
    gap: 10,
    marginBottom: 8,
  },
  quickPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: THEME.radius.pill,
    backgroundColor: 'rgba(4, 8, 18, 0.7)',
    borderWidth: 1,
    borderColor: THEME.colors.borderSpecular,
  },
  toolPillActive: {
    backgroundColor: THEME.colors.accentCobalt,
    borderColor: THEME.colors.accentCyan,
  },
  toolPillText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  seekBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeCodeText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontFamily: THEME.typography.monoFamily,
  },
  progressTrackHitbox: {
    flex: 1,
    paddingVertical: 8,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    backgroundColor: THEME.colors.accentElectric,
  },
  abMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: THEME.colors.statusWarning,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  playPauseMainOrb: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: THEME.colors.accentCobalt,
    borderWidth: 1.5,
    borderColor: THEME.colors.accentCyan,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniDockWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 100,
    zIndex: 60,
  },
  miniDockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    gap: 10,
  },
  miniVideoPreview: {
    width: 96,
    height: 56,
    borderRadius: THEME.radius.sm,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: THEME.colors.borderSpecular,
  },
  miniExpandBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(4, 8, 18, 0.78)',
    padding: 3,
    borderRadius: 4,
  },
  miniMetaBox: {
    flex: 1,
    gap: 3,
  },
  miniTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  miniTime: {
    color: THEME.colors.accentCyan,
    fontSize: 12,
    fontFamily: THEME.typography.monoFamily,
  },
  miniProgressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
    marginTop: 2,
  },
  miniProgressFill: {
    height: '100%',
    backgroundColor: THEME.colors.accentElectric,
  },
  miniIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: THEME.colors.glassSurfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
