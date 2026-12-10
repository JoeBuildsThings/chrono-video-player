# Chrono Player

An Android video player built on LibVLC, with swipe controls, a dark library that puts your videos first, and playback for YouTube links, HLS streams and direct video URLs.

![Build](https://github.com/JoeBuildsThings/chrono-video-player/actions/workflows/build-apk.yml/badge.svg)

Open videos from your phone or a stream link, resume where you left off, load external SRT/VTT subtitles, select embedded audio/subtitle tracks, and adjust playback without leaving the player. No account, ads, or analytics.

[Download the latest APK](https://github.com/JoeBuildsThings/chrono-video-player/releases/latest)

## Playback

Chrono uses the native LibVLC engine through @lunarr/vlc-player, rather than Expo's basic video backend. LibVLC gives Chrono broad media/container/codec and network-stream support while keeping native decoding, track selection, and playback controls.

## Control playback with your thumb

- Swipe vertically to adjust brightness and volume.
- Swipe horizontally to seek.
- Double-tap the left or right side to jump 10 seconds; double-tap the middle to play or pause.
- Pinch to zoom and lock the screen to prevent accidental touches.
- Choose automatic, hardware, or software decoding.
- Set an A-to-B repeat loop, adjust playback speed, and use the sleep timer.

## Library and resume

- Device videos are grouped into folders with search and sorting.
- Chrono saves watch progress while playing and when the player closes, so interrupted viewing can resume.
- Paste a YouTube link, pick a quality from Auto to 1080p, or play audio only.
- Play HLS streams and direct video links, and revisit recent links.
- Build a queue, reorder it, and see what plays next.

## Subtitles and audio

- Use embedded subtitle and audio tracks from the media file.
- Load external SRT/VTT subtitles, adjust their timing, and change text size.
- Adjust native subtitle and audio delay.
- Select an audio equalizer preset or tune its 10 bands.
- Set playback speed from 0.5x to 3x with pitch-preserving audio where supported.
- Boost player volume up to 200%.

## Privacy

Chrono has no account system, ads, or analytics. Watch history and preferences are stored on the device. When you play a stream, your device connects to the host you selected. When you paste a YouTube link, Chrono contacts YouTube directly to read that video's details and streams; YouTube sees your IP address as it would in a browser. Nothing is sent anywhere else.

## Install

1. Open the Releases page and download the newest APK.
2. Allow installs from your browser or file manager if Android asks.
3. Open Chrono and grant access to your videos.

## Build from source

You need Node.js supported by the project, JDK 17, and the Android SDK. Run npm install --legacy-peer-deps, then npx expo prebuild --platform android --clean, then assemble the Android release from the generated android directory.

LibVLC is a native dependency. Chrono therefore needs a freshly generated development/release build; it will not run with Expo Go. Pull requests and pushes to main are checked by GitHub Actions.

## Built with

Expo, React Native, LibVLC via @lunarr/vlc-player, Zustand, React Native Gesture Handler, and Reanimated.

## Licensing

Chrono's own source is provided under the MIT License. The VLC wrapper and bundled LibVLC engine have separate third-party license terms. Read THIRD_PARTY_NOTICES.md before redistributing builds.

## Author

Built by JoeBuildsThings.

## Licence

GNU General Public License v3.0 or later. See LICENSE and THIRD_PARTY_NOTICES.md.
