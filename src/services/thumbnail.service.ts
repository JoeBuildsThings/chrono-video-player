import AsyncStorage from '@react-native-async-storage/async-storage';
import * as VideoThumbnails from 'expo-video-thumbnails';

// expo-video-thumbnails decodes a full resolution frame per call on an unbounded IO pool
// and only catches IOException and RuntimeException, so an OutOfMemoryError from many
// parallel 1080p or 4K frames kills the process on a 3 GB, 32 bit phone. Every request
// goes through this queue: at most MAX_JOBS frames are decoded at once, the newest
// request runs first, and requests whose thumbnails left the screen are dropped.

const MAX_JOBS = 2;
const STORE_KEY = 'chrono.thumbs.v1';
const MAX_ENTRIES = 400;

type Listener = (path: string | null) => void;

interface Job {
  uri: string;
  listeners: Set<Listener>;
}

const memory = new Map<string, string | null>();
const queued = new Map<string, Job>();
const inflight = new Map<string, Job>();
let order: string[] = [];
let running = 0;
let persisted: Record<string, string> | null = null;
let loading: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function loadPersisted(): Promise<void> {
  if (persisted) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(STORE_KEY)
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : {};
        persisted = parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
      })
      .catch(() => {
        persisted = {};
      });
  }
  return loading;
}

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!persisted) return;
    const keys = Object.keys(persisted);
    if (keys.length > MAX_ENTRIES) {
      for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) delete persisted[k];
    }
    AsyncStorage.setItem(STORE_KEY, JSON.stringify(persisted)).catch(() => undefined);
  }, 2000);
}

async function extract(uri: string): Promise<string | null> {
  try {
    return (await VideoThumbnails.getThumbnailAsync(uri, { time: 12000, quality: 0.6 })).uri;
  } catch {
    try {
      // Clips shorter than 12 s have no frame there.
      return (await VideoThumbnails.getThumbnailAsync(uri, { time: 0, quality: 0.6 })).uri;
    } catch {
      return null;
    }
  }
}

function pump(): void {
  while (running < MAX_JOBS && order.length > 0) {
    const uri = order.pop() as string;
    const job = queued.get(uri);
    queued.delete(uri);
    if (!job || job.listeners.size === 0) continue;
    inflight.set(uri, job);
    running += 1;
    extract(uri)
      .then((path) => {
        memory.set(uri, path);
        if (path && persisted) {
          persisted[uri] = path;
          scheduleSave();
        }
        job.listeners.forEach((l) => l(path));
      })
      .finally(() => {
        inflight.delete(uri);
        running -= 1;
        pump();
      });
  }
}

/** Cached frame for a video, if one is known in this session. */
export function cachedThumbnail(uri: string): string | null | undefined {
  return memory.get(uri);
}

/**
 * Requests a frame for a local video. The listener fires once with a file URI, or null
 * when no frame could be made. Call the returned function when the thumbnail unmounts.
 */
export function requestThumbnail(uri: string, listener: Listener): () => void {
  let active = true;
  const deliver: Listener = (path) => {
    if (active) listener(path);
  };
  if (memory.has(uri)) {
    deliver(memory.get(uri) ?? null);
    return () => {
      active = false;
    };
  }
  loadPersisted().then(() => {
    if (!active) return;
    const saved = persisted?.[uri];
    if (saved) {
      memory.set(uri, saved);
      deliver(saved);
      return;
    }
    const current = inflight.get(uri);
    if (current) {
      current.listeners.add(deliver);
      return;
    }
    let job = queued.get(uri);
    if (!job) {
      job = { uri, listeners: new Set() };
      queued.set(uri, job);
    }
    job.listeners.add(deliver);
    order = order.filter((u) => u !== uri);
    order.push(uri);
    pump();
  });
  return () => {
    active = false;
    queued.get(uri)?.listeners.delete(deliver);
    inflight.get(uri)?.listeners.delete(deliver);
  };
}

/** Forgets a cached frame whose file is gone (Android may clear the cache folder). */
export function forgetThumbnail(uri: string): void {
  memory.delete(uri);
  if (persisted && persisted[uri]) {
    delete persisted[uri];
    scheduleSave();
  }
}
