import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import VLCPlayer, { VLCHardwareDecoder } from '@lunarr/vlc-player';
import type {
  VLCPlayerRef,
  VLCPlayerSource,
  VLCPlayerTracks,
  VLCProgressEvent,
  VLCResizeMode,
  VLCSnapshotEvent,
  VLCStateChangeEvent,
} from '@lunarr/vlc-player';
import { useKeepAwake } from 'expo-keep-awake';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { DECODER_ORDER, usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { HardwareService } from '../../services/hardware.service';
import { SubtitleService } from '../../services/subtitle.service';
import { formatDurationMs } from '../../engine/gesture.math';
import type { DecoderMode, VideoItem } from '../../core/types';
import { GlassPanel } from '../common/GlassPanel';
import { Thumb } from '../common/Thumb';
import { THEME } from '../../core/constants/theme';
import { C } from '../tokens';
import { MINI_PLAYER_GAP, useTabBarHeight } from '../shell/TabBar';
import {
  beginReload,
  initialResumeState,
  onMediaOpened,
  onMediaProgress,
  onUserSeek,
  reloadTarget,
  startTimeOption,
  takeCarryTracks,
  TrackChoice,
} from './resume.logic';
import { GestureLayer } from './GestureLayer';
import { CenterTransport, LandscapeBottom, LeftRail, PlayerActions, PortraitChips, SheetId, TopBar } from './PlayerHud';
import { SeekBar } from './SeekBar';
import { DecoderSheet, SpeedSheet, TracksSheet } from './PlayerSheets';
import { OverflowSheet } from './OverflowSheet';
import { ASPECT_LABEL, ASPECT_RATIO_VALUE } from './labels';

/** Keeps touches clear of the Android back gesture and the home bar (dp). */
const EDGE_X = 28;
const EDGE_Y = 28;
const HUD_HIDE_MS = 4000;
const LOCK_ICON_MS = 2500;
const TOAST_MS = 1400;
const TOP_BAR = 56;
const FULL_BOX = { width: '100%', height: '100%' } as const;

const RESIZE: Record<string, VLCResizeMode> = {
  FIT: 'contain',
  FILL: 'cover',
  STRETCH: 'stretch',
  // The fixed ratios size the box below, then the video fills that box.
  '16:9': 'stretch',
  '4:3': 'stretch',
};

/** libVLC draws embedded subtitles at video height / N, so a larger size means a smaller N. */
function relFontSize(px: number): number {
  return Math.max(6, Math.min(24, Math.round((16 * 18) / Math.max(10, px))));
}

/** Fits a forced ratio inside a frame. */
function fitBox(frameW: number, frameH: number, ratio: number) {
  if (frameW <= 0 || frameH <= 0) return { width: frameW, height: frameH };
  return frameW / frameH > ratio ? { width: frameH * ratio, height: frameH } : { width: frameW, height: frameW / ratio };
}

function nextDecoder(mode: DecoderMode): DecoderMode {
  return DECODER_ORDER[(DECODER_ORDER.indexOf(mode) + 1) % DECODER_ORDER.length];
}

export const VideoPlayerScreen: React.FC = () => {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  // Narrow selection: nothing here follows the position, so progress ticks re-render
  // only the seek bar, the subtitle line and the mini progress, not this host.
  const p = usePlayerStore(
    useShallow((s) => ({
      activeVideo: s.activeVideo,
      isMinimized: s.isMinimized,
      isPlaying: s.isPlaying,
      playbackSpeed: s.playbackSpeed,
      volumeBoost: s.volumeBoost,
      isMuted: s.isMuted,
      decoderMode: s.decoderMode,
      aspectRatio: s.aspectRatio,
      zoomScale: s.zoomScale,
      isBackgroundAudioEnabled: s.isBackgroundAudioEnabled,
      isHudVisible: s.isHudVisible,
      isLocked: s.isLocked,
      subtitleOffsetMs: s.subtitleOffsetMs,
      audioOffsetMs: s.audioOffsetMs,
      eqBands: s.eqBands,
      sleepActive: s.sleepTimerRemainingSec !== null,
      activeSubtitleId: s.activeSubtitleId,
    }))
  );
  const { activeVideo, isMinimized, decoderMode } = p;

  const videoRef = useRef<VLCPlayerRef | null>(null);
  const [nativeTracks, setNativeTracks] = useState<VLCPlayerTracks | null>(null);
  const nativeTracksRef = useRef<VLCPlayerTracks | null>(null);
  /** The viewer's embedded subtitle choice; -2 until the media reports one. */
  const nativeSubtitleTrackRef = useRef(-2);
  const lastAbSeekAtRef = useRef(0);
  const lastProgressSavedAtRef = useRef(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [lockIconVisible, setLockIconVisible] = useState(false);
  const lockTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [hudPoke, setHudPoke] = useState(0);
  const pendingSnapshot = useRef<string | null>(null);

  // ---- Media source and resume ----

  const resumeRef = useRef(initialResumeState());
  const lastVideoIdRef = useRef<string | null>(null);
  const appliedGenerationRef = useRef(-1);

  const mediaKey = activeVideo
    ? [activeVideo.id, activeVideo.uri, decoderMode, (activeVideo.extraMediaOptions ?? []).join(' ')].join('|')
    : '';

  // The source changes only with the media key (video or decoder). Rotation, the mini
  // player, pause and speed keep the same native view and the same libVLC instance.
  const vlcSource = useMemo<VLCPlayerSource | undefined>(() => {
    if (!activeVideo) return undefined;
    const st = usePlayerStore.getState();
    const sameVideo = lastVideoIdRef.current === activeVideo.id;
    // Position at the moment of the switch: the store holds the last progress the
    // current media reported; from here on its late events are ignored.
    const target = reloadTarget(resumeRef.current, sameVideo, st.positionMs);
    let carry: TrackChoice | null = null;
    if (sameVideo) {
      const tracks = nativeTracksRef.current;
      carry = {
        audioId: tracks && tracks.audioIndex >= 0 ? tracks.audioIndex : null,
        subtitleId: nativeSubtitleTrackRef.current !== -2 ? nativeSubtitleTrackRef.current : null,
      };
    } else {
      nativeTracksRef.current = null;
      nativeSubtitleTrackRef.current = -2;
    }
    resumeRef.current = beginReload(resumeRef.current, mediaKey, target, carry);
    lastVideoIdRef.current = activeVideo.id;

    // HW+ decodes and renders on the GPU, HW decodes in hardware only, SW is software.
    const hwDecoderEnabled =
      decoderMode === 'SW'
        ? VLCHardwareDecoder.Disabled
        : decoderMode === 'HW'
        ? VLCHardwareDecoder.DecodeOnly
        : VLCHardwareDecoder.Full;
    const start = startTimeOption(target);
    return {
      uri: activeVideo.uri,
      isNetwork: Boolean(activeVideo.isNetworkStream),
      hwDecoderEnabled,
      // Fixed here: the wrapper otherwise copies the autoplay prop into the source, and a
      // pause would then change the source and rebuild the whole player.
      autoplay: true,
      mediaOptions: [
        ':audio-time-stretch',
        ':subsdec-encoding=UTF-8',
        // Embedded subtitle size, read when the media opens.
        `:freetype-rel-fontsize=${relFontSize(st.subtitleFontSize)}`,
        ...(activeVideo.isNetworkStream ? [':network-caching=3000'] : []),
        ...(activeVideo.extraMediaOptions ?? []),
        ...(start ? [start] : []),
      ],
    };
  }, [mediaKey]);

  useEffect(() => {
    if (!mediaKey) return;
    setPlaybackError(null);
    usePlayerStore.getState().setPlaybackStatus({ isBuffering: true });
    if (nativeTracksRef.current === null) setNativeTracks(null);
  }, [mediaKey]);

  // ---- Effects that follow session values ----

  const applyAudioEffects = useCallback(() => {
    const player = videoRef.current;
    if (!player) return;
    const st = usePlayerStore.getState();
    try {
      player.setAudioDelay(st.audioOffsetMs * 1000);
      player.setSubtitleDelay(st.subtitleOffsetMs * 1000);
      const eqOn = st.eqBands.some((g) => g !== 0);
      player.setEqualizerEnabled(eqOn);
      if (eqOn) {
        player.setEqualizerPreamp(0);
        player.setEqualizerBandGains(st.eqBands.join(','));
      }
    } catch {
      // The native view can be between players for a moment.
    }
  }, []);

  useEffect(applyAudioEffects, [p.audioOffsetMs, p.subtitleOffsetMs, p.eqBands, applyAudioEffects]);

  useEffect(() => {
    void HardwareService.getBrightness().then((b) => usePlayerStore.getState().setBrightness(b));
    return () => {
      void HardwareService.unlockOrientation();
    };
  }, []);

  useEffect(() => {
    if (!p.sleepActive) return;
    const timer = setInterval(() => {
      if (usePlayerStore.getState().tickSleepTimer()) videoRef.current?.pause();
    }, 1000);
    return () => clearInterval(timer);
  }, [p.sleepActive]);

  // Subtitle files are drawn by the app, so the engine's own track goes off meanwhile.
  useEffect(() => {
    if (p.activeSubtitleId !== null) {
      videoRef.current?.selectSubtitleTrack(-1);
    } else if (nativeSubtitleTrackRef.current !== -2) {
      videoRef.current?.selectSubtitleTrack(nativeSubtitleTrackRef.current);
    }
  }, [p.activeSubtitleId]);

  // Controls hide after a while during playback.
  useEffect(() => {
    if (!p.isHudVisible || p.isLocked || !p.isPlaying || sheet || isMinimized) return;
    const t = setTimeout(() => usePlayerStore.getState().toggleHud(false), HUD_HIDE_MS);
    return () => clearTimeout(t);
  }, [p.isHudVisible, p.isLocked, p.isPlaying, sheet, isMinimized, hudPoke]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (lockTimer.current) clearTimeout(lockTimer.current);
    },
    []
  );

  // ---- Helpers ----

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const saveCurrentProgress = useCallback(async () => {
    const st = usePlayerStore.getState();
    const video = st.activeVideo;
    if (!video || st.positionMs <= 1000) return;
    await useLibraryStore.getState().recordPlaybackProgress({
      videoId: video.id,
      uri: video.uri,
      title: video.title,
      lastPositionMs: st.positionMs,
      durationMs: st.durationMs || video.duration,
      updatedAt: Date.now(),
      playbackSpeed: st.playbackSpeed,
      subtitleOffsetMs: st.subtitleOffsetMs,
      audioOffsetMs: st.audioOffsetMs,
    });
  }, []);

  const seek = useCallback((ms: number) => {
    const st = usePlayerStore.getState();
    const clamped = Math.max(0, Math.min(st.durationMs > 0 ? st.durationMs : ms, ms));
    const r = onUserSeek(resumeRef.current, clamped);
    resumeRef.current = r.state;
    st.setPlaybackStatus({ positionMs: clamped });
    if (r.seekNow) {
      try {
        videoRef.current?.seek(clamped / 1000);
      } catch {
        // The next progress event corrects the bar.
      }
    }
  }, []);

  const togglePlay = useCallback(() => {
    const player = videoRef.current;
    if (!player) return;
    if (usePlayerStore.getState().isPlaying) player.pause();
    else player.play();
  }, []);

  const applyDecoder = useCallback(
    (mode: DecoderMode) => {
      const st = usePlayerStore.getState();
      if (mode === st.decoderMode) return;
      setPlaybackError(null);
      // This video only. The new source reloads at the current position (see vlcSource).
      st.setDecoderMode(mode);
      showToast(`Decoder ${mode}`);
    },
    [showToast]
  );

  const loadSubtitleFile = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const track = await SubtitleService.loadSubtitleFromUri(asset.uri, asset.name);
      usePlayerStore.getState().addSubtitleTrack(track);
      setSheet(null);
    } catch {
      showToast('Could not read that subtitle file');
    }
  }, [showToast]);

  const selectEmbeddedSubtitle = useCallback((id: number) => {
    nativeSubtitleTrackRef.current = id;
    usePlayerStore.getState().selectSubtitleTrack(null);
    videoRef.current?.selectSubtitleTrack(id);
    videoRef.current?.getTracks();
  }, []);

  const selectAudio = useCallback((id: number) => {
    videoRef.current?.selectAudioTrack(id);
    videoRef.current?.getTracks();
  }, []);

  const screenshot = useCallback(() => {
    if (!videoRef.current) return;
    try {
      const file = new File(Paths.cache, `chrono_shot_${Date.now()}.png`);
      pendingSnapshot.current = file.uri;
      videoRef.current.snapshot(file.uri);
    } catch {
      pendingSnapshot.current = null;
      showToast('Screenshot failed');
    }
  }, [showToast]);

  const onSnapshot = useCallback(
    async (e: VLCSnapshotEvent) => {
      const uri = pendingSnapshot.current;
      pendingSnapshot.current = null;
      if (!uri || e.isSuccess !== 1) {
        showToast('Screenshot failed');
        return;
      }
      try {
        try {
          await Asset.create(uri);
        } catch {
          // Android 9 and older need the write permission first.
          const perm = await requestPermissionsAsync(true);
          if (!perm.granted) throw new Error('denied');
          await Asset.create(uri);
        }
        showToast('Screenshot saved to Photos');
      } catch {
        showToast('Screenshot not saved');
      } finally {
        try {
          new File(uri).delete();
        } catch {
          // A cache file; the system clears it anyway.
        }
      }
    },
    [showToast]
  );

  // ---- Native events ----

  const onLoad = useCallback((e: VLCProgressEvent) => {
    const dur = Math.max(0, Math.round((e.duration || 0) * 1000));
    // Opening of the new media: from here progress belongs to it.
    resumeRef.current = onMediaOpened(resumeRef.current, dur);
    usePlayerStore.getState().setPlaybackStatus(dur > 0 ? { durationMs: dur, isBuffering: false } : { isBuffering: false });
    videoRef.current?.getTracks();
  }, []);

  const onProgress = useCallback((e: VLCProgressEvent) => {
    const st = usePlayerStore.getState();
    const pos = Math.max(0, Math.round(e.currentTime * 1000));
    const dur = Math.max(0, Math.round(e.duration * 1000)) || st.durationMs;

    const r = onMediaProgress(resumeRef.current, pos, dur);
    resumeRef.current = r.state;
    if (r.seekToMs !== null) videoRef.current?.seek(r.seekToMs / 1000);
    if (!r.accept) return;

    const ab = st.abRepeat;
    if (ab.enabled && ab.pointAMs !== null && ab.pointBMs !== null && pos >= ab.pointBMs) {
      if (Date.now() - lastAbSeekAtRef.current > 500) {
        lastAbSeekAtRef.current = Date.now();
        videoRef.current?.seek(ab.pointAMs / 1000);
        st.setPlaybackStatus({ positionMs: ab.pointAMs, durationMs: dur });
      }
      return;
    }

    st.setPlaybackStatus({ positionMs: pos, durationMs: dur });

    const video = st.activeVideo;
    if (video && pos > 1000 && Date.now() - lastProgressSavedAtRef.current >= 5000) {
      lastProgressSavedAtRef.current = Date.now();
      void useLibraryStore.getState().recordPlaybackProgress({
        videoId: video.id,
        uri: video.uri,
        title: video.title,
        lastPositionMs: pos,
        durationMs: dur || video.duration,
        updatedAt: Date.now(),
        playbackSpeed: st.playbackSpeed,
        subtitleOffsetMs: st.subtitleOffsetMs,
        audioOffsetMs: st.audioOffsetMs,
      });
    }
  }, []);

  const onPlaying = useCallback(() => {
    usePlayerStore.getState().setPlaybackStatus({ isPlaying: true, isBuffering: false });
    // Delays and the equaliser live on the libVLC player, so a new media needs them again.
    if (appliedGenerationRef.current !== resumeRef.current.generation) {
      appliedGenerationRef.current = resumeRef.current.generation;
      applyAudioEffects();
    }
    videoRef.current?.getTracks();
  }, [applyAudioEffects]);

  const onPaused = useCallback(() => {
    usePlayerStore.getState().setPlaybackStatus({ isPlaying: false, isBuffering: false });
  }, []);

  const onBuffer = useCallback((e: VLCStateChangeEvent) => {
    const buffering = e.isBuffering !== false && (e.bufferRate ?? 0) < 100;
    if (usePlayerStore.getState().isBuffering !== buffering) {
      usePlayerStore.getState().setPlaybackStatus({ isBuffering: buffering });
    }
  }, []);

  const onEnd = useCallback(() => {
    const next = usePlayerStore.getState().playNextInQueue();
    if (!next) {
      const st = usePlayerStore.getState();
      st.setPlaybackStatus({ isPlaying: false, isBuffering: false, positionMs: st.durationMs });
      void saveCurrentProgress();
    }
  }, [saveCurrentProgress]);

  const onError = useCallback(() => {
    setPlaybackError('Could not play this media with this decoder. Try another decoder, file or stream.');
    usePlayerStore.getState().setPlaybackStatus({ isBuffering: false, isPlaying: false });
  }, []);

  const onTracks = useCallback((tracks: VLCPlayerTracks) => {
    const st = usePlayerStore.getState();
    const hasTracks = tracks.audio.some((t) => t.id >= 0) || tracks.subtitle.some((t) => t.id >= 0);
    const taken = takeCarryTracks(resumeRef.current, hasTracks);
    resumeRef.current = taken.state;
    if (taken.carry) {
      // Same tracks as before the decoder switch (libVLC track ids are stable per file).
      const { audioId, subtitleId } = taken.carry;
      if (audioId !== null && audioId !== tracks.audioIndex && tracks.audio.some((t) => t.id === audioId)) {
        videoRef.current?.selectAudioTrack(audioId);
      }
      if (subtitleId !== null) nativeSubtitleTrackRef.current = subtitleId;
      const wantSub = st.activeSubtitleId !== null ? -1 : subtitleId;
      if (wantSub !== null && wantSub !== tracks.subtitleIndex) videoRef.current?.selectSubtitleTrack(wantSub);
      videoRef.current?.getTracks();
      return;
    }
    nativeTracksRef.current = tracks;
    setNativeTracks(tracks);
    if (st.activeSubtitleId !== null) {
      if (tracks.subtitleIndex >= 0) {
        nativeSubtitleTrackRef.current = tracks.subtitleIndex;
        videoRef.current?.selectSubtitleTrack(-1);
      }
    } else {
      nativeSubtitleTrackRef.current = tracks.subtitleIndex;
    }
  }, []);

  const onRequestNext = useCallback(() => {
    usePlayerStore.getState().playNextInQueue();
  }, []);
  const onRequestPrevious = useCallback(() => {
    usePlayerStore.getState().playPrevInQueue();
  }, []);

  // ---- Actions for the controls (stable) ----

  const landscapeRef = useRef(landscape);
  landscapeRef.current = landscape;

  const actions = useMemo<PlayerActions>(
    () => ({
      poke: () => setHudPoke((n) => n + 1),
      back: () => {
        void (async () => {
          await saveCurrentProgress();
          await HardwareService.unlockOrientation();
          usePlayerStore.getState().closePlayer();
        })();
      },
      minimise: () => {
        void (async () => {
          setSheet(null);
          await saveCurrentProgress();
          await HardwareService.lockPortrait();
          usePlayerStore.getState().minimizePlayer();
        })();
      },
      togglePlay: () => {
        setHudPoke((n) => n + 1);
        togglePlay();
      },
      previous: () => {
        setHudPoke((n) => n + 1);
        const st = usePlayerStore.getState();
        // Like most players: restart first, go back on a second press near the start.
        if (st.positionMs > 3000 || !st.playPrevInQueue()) seek(0);
      },
      next: () => {
        setHudPoke((n) => n + 1);
        usePlayerStore.getState().playNextInQueue();
      },
      seek: (ms: number) => {
        setHudPoke((n) => n + 1);
        seek(ms);
      },
      openSheet: (id: SheetId) => setSheet(id),
      cycleDecoder: () => applyDecoder(nextDecoder(usePlayerStore.getState().decoderMode)),
      toggleBackground: () => {
        const st = usePlayerStore.getState();
        st.toggleBackgroundAudio();
        showToast(st.isBackgroundAudioEnabled ? 'Background play off' : 'Background play on');
        setHudPoke((n) => n + 1);
      },
      rotate: () => {
        setHudPoke((n) => n + 1);
        void (landscapeRef.current ? HardwareService.lockPortrait() : HardwareService.lockLandscape());
      },
      screenshot: () => {
        setHudPoke((n) => n + 1);
        screenshot();
      },
      toggleLock: () => {
        const st = usePlayerStore.getState();
        const locking = !st.isLocked;
        if (locking) setSheet(null);
        st.toggleLock();
        if (lockTimer.current) clearTimeout(lockTimer.current);
        setLockIconVisible(locking);
        if (locking) lockTimer.current = setTimeout(() => setLockIconVisible(false), LOCK_ICON_MS);
      },
      cycleAspect: () => {
        usePlayerStore.getState().cycleAspectRatio();
        showToast(ASPECT_LABEL[usePlayerStore.getState().aspectRatio]);
        setHudPoke((n) => n + 1);
      },
    }),
    [applyDecoder, saveCurrentProgress, screenshot, seek, showToast, togglePlay]
  );

  const onSingleTap = useCallback(() => {
    const st = usePlayerStore.getState();
    if (st.isLocked) {
      setLockIconVisible(true);
      if (lockTimer.current) clearTimeout(lockTimer.current);
      lockTimer.current = setTimeout(() => setLockIconVisible(false), LOCK_ICON_MS);
      return;
    }
    st.toggleHud();
  }, []);

  const nowPlayingMetadata = useMemo(
    () => (activeVideo ? { title: activeVideo.title, album: 'Chrono Player' } : undefined),
    [activeVideo?.title]
  );

  if (!activeVideo) return null;

  // ---- Layout. The native video view keeps one place in the tree in every mode. ----

  const videoTop = insets.top + TOP_BAR;
  const portraitVideoH = Math.round((width * 9) / 16);
  const frame = isMinimized ? { w: 96, h: 56 } : landscape ? { w: width, h: height } : { w: width, h: portraitVideoH };
  const forcedRatio = isMinimized ? undefined : ASPECT_RATIO_VALUE[p.aspectRatio];
  // Fit, fill and stretch use the whole frame; 16:9 and 4:3 size a box the video fills.
  const box = forcedRatio ? fitBox(frame.w, frame.h, forcedRatio) : FULL_BOX;
  const frameStyle = isMinimized
    ? styles.miniFrame
    : landscape
    ? styles.landFrame
    : [styles.portraitFrame, { top: videoTop, height: portraitVideoH }];
  const hudOn = p.isHudVisible && !p.isLocked && !isMinimized;
  // Locked in portrait: the whole screen takes the tap that reveals the unlock button.
  const gestureArea =
    landscape || p.isLocked
      ? {
          left: Math.max(insets.left, EDGE_X),
          right: Math.max(insets.right, EDGE_X),
          top: Math.max(insets.top, EDGE_Y),
          bottom: Math.max(insets.bottom, EDGE_Y),
        }
      : { left: EDGE_X, right: EDGE_X, top: videoTop, height: portraitVideoH };

  const videoView = (
    <View key="video" style={frameStyle} pointerEvents="none">
      <View
        style={[styles.box, { width: box.width, height: box.height }, !isMinimized && { transform: [{ scale: p.zoomScale }] }]}
      >
        <VLCPlayer
          ref={videoRef}
          source={vlcSource}
          style={styles.videoElement}
          resizeMode={isMinimized ? 'cover' : RESIZE[p.aspectRatio] ?? 'contain'}
          autoAspectRatio={false}
          paused={!p.isPlaying}
          rate={p.playbackSpeed}
          volume={Math.round(Math.max(0, Math.min(2, p.volumeBoost)) * 100)}
          muted={p.isMuted}
          continueAudioInBackground={p.isBackgroundAudioEnabled}
          showNowPlaying
          nowPlayingMetadata={nowPlayingMetadata}
          progressUpdateInterval={isMinimized ? 1000 : 250}
          onLoad={onLoad}
          onProgress={onProgress}
          onPlaying={onPlaying}
          onPaused={onPaused}
          onBuffer={onBuffer}
          onEnd={onEnd}
          onError={onError}
          onTracks={onTracks}
          onSnapshot={onSnapshot}
          onRequestNext={onRequestNext}
          onRequestPrevious={onRequestPrevious}
        />
      </View>
    </View>
  );

  if (isMinimized) {
    const expand = usePlayerStore.getState().expandPlayer;
    return (
      <View
        style={[
          styles.miniDockWrapper,
          { bottom: tabBarHeight + MINI_PLAYER_GAP, left: 16 + insets.left, right: 16 + insets.right },
        ]}
        pointerEvents="box-none"
      >
        {videoView}
        <GlassPanel style={styles.miniDockCard} intensity={55} heavy activeBorder>
          <Pressable style={styles.miniVideoPreview} onPress={expand} accessibilityRole="button" accessibilityLabel="Open full player" />
          <TouchableOpacity
            style={styles.miniMetaBox}
            onPress={expand}
            accessibilityRole="button"
            accessibilityLabel={`Open full player, ${activeVideo.title}`}
          >
            <Text style={styles.miniTitle} numberOfLines={1}>
              {activeVideo.title}
            </Text>
            <MiniProgress decoder={decoderMode} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.miniIconBtn} hitSlop={4}
            onPress={togglePlay}
            accessibilityRole="button"
            accessibilityLabel={p.isPlaying ? 'Pause' : 'Play'}
          >
            <Ionicons name={p.isPlaying ? 'pause' : 'play'} size={20} color={THEME.colors.accentCyan} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.miniIconBtn} hitSlop={4} onPress={actions.back} accessibilityRole="button" accessibilityLabel="Close player">
            <Ionicons name="close" size={20} color={THEME.colors.textSecondary} />
          </TouchableOpacity>
        </GlassPanel>
        <View pointerEvents="none" style={styles.miniBadge}>
          <Ionicons name="expand-outline" size={12} color={THEME.colors.textPrimary} />
        </View>
      </View>
    );
  }

  const fallback = nextDecoder(decoderMode);
  const errorBanner = playbackError ? (
    <View style={[styles.errorWrap, { top: (landscape ? insets.top : videoTop) + 12 }]}>
      <View style={styles.errorCard}>
        <Ionicons name="warning-outline" size={20} color={C.danger} />
        <Text style={styles.errorText} numberOfLines={3}>
          {playbackError}
        </Text>
        <TouchableOpacity
          style={styles.errorBtn}
          onPress={actions.cycleDecoder}
          accessibilityRole="button"
          accessibilityLabel={`Try decoder ${fallback}`}
        >
          <Text style={styles.errorBtnText}>Try {fallback}</Text>
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  const unlockButton =
    p.isLocked && lockIconVisible ? (
      <View
        pointerEvents="box-none"
        style={[styles.unlockWrap, landscape ? StyleSheet.absoluteFill : { top: videoTop, left: 0, right: 0, height: portraitVideoH }]}
      >
        <Pressable onPress={actions.toggleLock} style={styles.unlock} accessibilityRole="button" accessibilityLabel="Unlock controls">
          <Ionicons name="lock-closed" size={26} color={C.accentInk} />
        </Pressable>
      </View>
    ) : null;

  const toastView = toast ? (
    <View pointerEvents="none" style={[styles.toastWrap, { top: landscape ? Math.max(insets.top, 8) + 72 : videoTop + 16 }]}>
      <Text style={styles.toast}>{toast}</Text>
    </View>
  ) : null;

  const sheets = (
    <>
      {sheet === 'speed' ? <SpeedSheet visible onClose={() => setSheet(null)} /> : null}
      {sheet === 'decoder' ? <DecoderSheet visible onClose={() => setSheet(null)} onApply={applyDecoder} /> : null}
      {sheet === 'audio' || sheet === 'subtitle' ? (
        <TracksSheet
          visible
          kind={sheet}
          onClose={() => setSheet(null)}
          tracks={nativeTracks}
          onSelectAudio={selectAudio}
          onSelectEmbeddedSubtitle={selectEmbeddedSubtitle}
          onLoadSubtitleFile={loadSubtitleFile}
        />
      ) : null}
      {sheet === 'more' ? <OverflowSheet visible onClose={() => setSheet(null)} /> : null}
    </>
  );

  const subtitles =
    p.activeSubtitleId !== null ? (
      <View
        pointerEvents="none"
        style={[
          styles.subWrap,
          landscape ? { bottom: hudOn ? 150 : 28 } : { top: videoTop, height: portraitVideoH - 10, justifyContent: 'flex-end' },
        ]}
      >
        <ExternalSubtitle landscape={landscape} />
      </View>
    ) : null;

  if (landscape) {
    return (
      <View style={styles.fullScreenOverlay}>
        {videoView}
        <GestureLayer style={[styles.gestureArea, gestureArea]} onSingleTap={onSingleTap} onSeek={seek} onTogglePlay={togglePlay} />
        {subtitles}
        {hudOn ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />
            <View
              style={[styles.landTop, { top: Math.max(insets.top, 8), left: Math.max(insets.left, 12), right: Math.max(insets.right, 12) }]}
              pointerEvents="box-none"
            >
              <TopBar landscape actions={actions} />
            </View>
            <CenterTransport actions={actions} />
            <View style={[styles.landRail, { left: Math.max(insets.left, 16) }]} pointerEvents="box-none">
              <LeftRail actions={actions} canScreenshot />
            </View>
            <View
              style={[
                styles.landBottom,
                { left: Math.max(insets.left, 16), right: Math.max(insets.right, 16), bottom: Math.max(insets.bottom, 10) },
              ]}
              pointerEvents="box-none"
            >
              <LandscapeBottom actions={actions} />
            </View>
          </View>
        ) : null}
        {unlockButton}
        {toastView}
        {errorBanner}
        {sheets}
      </View>
    );
  }

  return (
    <View style={styles.fullScreenOverlay}>
      {videoView}
      <GestureLayer style={[styles.gestureArea, gestureArea]} onSingleTap={onSingleTap} onSeek={seek} onTogglePlay={togglePlay} />
      {subtitles}
      <View style={[styles.portraitTop, { top: insets.top }]} pointerEvents="box-none">
        {!p.isLocked ? <TopBar landscape={false} actions={actions} /> : null}
      </View>
      {hudOn ? (
        <View style={[styles.portraitCentre, { top: videoTop, height: portraitVideoH }]} pointerEvents="box-none">
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />
          <CenterTransport actions={actions} compact />
        </View>
      ) : null}
      <View
        style={[styles.portraitPanel, { top: videoTop + portraitVideoH }]}
        pointerEvents={p.isLocked ? 'none' : 'auto'}
      >
        {p.isLocked ? null : <PortraitPanel actions={actions} bottomInset={insets.bottom} />}
      </View>
      {unlockButton}
      {toastView}
      {errorBanner}
      {sheets}
    </View>
  );
};

/** Below the video in portrait: seek bar, chips and the queue. */
const PortraitPanel: React.FC<{ actions: PlayerActions; bottomInset: number }> = React.memo(({ actions, bottomInset }) => {
  const { video, playlist, decoder } = usePlayerStore(
    useShallow((s) => ({ video: s.activeVideo, playlist: s.playlist, decoder: s.decoderMode }))
  );
  const upNext = useMemo(() => {
    if (!video) return [] as VideoItem[];
    const idx = playlist.findIndex((v) => v.id === video.id);
    return idx >= 0 ? playlist.slice(idx + 1, idx + 6) : [];
  }, [playlist, video]);
  if (!video) return null;
  return (
    <ScrollView contentContainerStyle={[styles.panel, { paddingBottom: bottomInset + 32 }]}>
      <View style={styles.panelSeek}>
        <SeekBar onSeek={actions.seek} onInteract={actions.poke} />
      </View>
      <PortraitChips actions={actions} />
      <View style={styles.panelBody}>
        <Text style={styles.meta} numberOfLines={1}>
          {video.folderName} · {decoder}
        </Text>
        {upNext.length > 0 ? (
          <View style={styles.upNext}>
            <Text style={styles.section}>Up next</Text>
            {upNext.map((v) => (
              <TouchableOpacity
                key={v.id}
                style={styles.next}
                onPress={() => usePlayerStore.getState().playFromQueue(v)}
                accessibilityRole="button"
                accessibilityLabel={`Play ${v.title}`}
              >
                <Thumb uri={v.uri} remote={v.thumbnail} style={styles.nextThumb} radius={12} />
                <View style={styles.flex}>
                  <Text style={styles.nextTitle} numberOfLines={2}>
                    {v.title}
                  </Text>
                  <Text style={styles.metaSmall}>{v.folderName}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
});

/** Cues from a subtitle file, drawn by the app. Follows the position on its own. */
const ExternalSubtitle: React.FC<{ landscape: boolean }> = ({ landscape }) => {
  const { positionMs, tracks, activeId, offset, fontSize } = usePlayerStore(
    useShallow((s) => ({
      positionMs: s.positionMs,
      tracks: s.subtitleTracks,
      activeId: s.activeSubtitleId,
      offset: s.subtitleOffsetMs,
      fontSize: s.subtitleFontSize,
    }))
  );
  const track = tracks.find((t) => t.id === activeId);
  const cue = track ? SubtitleService.findActiveCue(track.cues, positionMs, offset) : null;
  if (!cue) return null;
  return (
    <View style={styles.subPill}>
      <Text style={[styles.subText, { fontSize: landscape ? fontSize : Math.min(fontSize, 18) }]}>{cue.text}</Text>
    </View>
  );
};

const MiniProgress: React.FC<{ decoder: DecoderMode }> = ({ decoder }) => {
  const { positionMs, durationMs } = usePlayerStore(useShallow((s) => ({ positionMs: s.positionMs, durationMs: s.durationMs })));
  const ratio = durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;
  return (
    <>
      <Text style={styles.miniTime}>
        {formatDurationMs(positionMs)} / {formatDurationMs(durationMs)} · {decoder}
      </Text>
      <View style={styles.miniProgressTrack}>
        <View style={[styles.miniProgressFill, { width: `${ratio * 100}%` }]} />
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fullScreenOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000000',
    zIndex: 50,
  },
  landFrame: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#000' },
  portraitFrame: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#000' },
  miniFrame: {
    position: 'absolute',
    left: 8,
    top: 8,
    width: 96,
    height: 56,
    zIndex: 2,
    elevation: 2,
    borderRadius: THEME.radius.sm,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: { alignItems: 'center', justifyContent: 'center' },
  videoElement: { width: '100%', height: '100%' },
  gestureArea: { position: 'absolute' },
  scrim: { backgroundColor: 'rgba(0,0,0,0.38)' },
  landTop: { position: 'absolute' },
  landRail: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  landBottom: { position: 'absolute' },
  portraitTop: { position: 'absolute', left: 12, right: 12 },
  portraitCentre: { position: 'absolute', left: 0, right: 0 },
  portraitPanel: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  panel: { paddingTop: 8 },
  panelSeek: { paddingHorizontal: 12, marginBottom: 8 },
  panelBody: { paddingHorizontal: 20, paddingTop: 16 },
  meta: { color: C.muted, fontSize: 12.5, fontFamily: 'monospace' },
  metaSmall: { color: C.muted, fontSize: 12, fontFamily: 'monospace', marginTop: 2 },
  upNext: { marginTop: 22 },
  section: { color: C.fg, fontSize: 17, fontWeight: '600', marginBottom: 10 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 7, minHeight: 44 },
  nextThumb: { width: 112, aspectRatio: 16 / 9 },
  nextTitle: { color: C.fg, fontSize: 14.5, fontWeight: '500', lineHeight: 19 },
  subWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  subPill: { backgroundColor: 'rgba(0,0,0,0.72)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5, maxWidth: '100%' },
  subText: { color: '#FFFFFF', fontWeight: '500', textAlign: 'center' },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: {
    color: C.fg,
    fontSize: 14,
    fontWeight: '600',
    backgroundColor: 'rgba(16,18,20,0.92)',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 18,
    overflow: 'hidden',
  },
  unlockWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  unlock: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  errorWrap: { position: 'absolute', left: 16, right: 16 },
  errorCard: { backgroundColor: C.s2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorText: { color: C.fg, fontSize: 13, flex: 1 },
  errorBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.accent, justifyContent: 'center' },
  errorBtnText: { color: C.accentInk, fontSize: 13, fontWeight: '700' },
  // Mini player dock; bottom, left and right are set inline to sit above the tab bar.
  miniDockWrapper: {
    position: 'absolute',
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
  },
  miniBadge: {
    position: 'absolute',
    left: 8 + 96 - 22,
    top: 8 + 56 - 22,
    zIndex: 3,
    elevation: 3,
    backgroundColor: 'rgba(4, 8, 18, 0.78)',
    padding: 3,
    borderRadius: 4,
  },
  miniMetaBox: {
    flex: 1,
    gap: 3,
    minHeight: 44,
    justifyContent: 'center',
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
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: THEME.colors.glassSurfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
