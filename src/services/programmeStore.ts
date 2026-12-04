import { CHANNELS } from '../data/channels';
import type { ShowSeed } from '../data/showLineup';
import type { ChannelDefinition, ChannelId, MediaItem } from '../types/broadcast';
import { BUMPER_DURATION_SEC } from './scheduleEngine';

export interface ChannelProgrammeConfig {
  mode: 'auto' | 'custom';
  customQueue: MediaItem[];
  /** Normalized show titles disabled in Auto mode */
  disabledShows: string[];
  /** User-added ShowSeeds tracked by this channel */
  extraShows: ShowSeed[];
  shuffleNonce: number;
  /** Extra wall-clock offset (seconds) set when the user clicks "Air Now" */
  manualOffsetSec: number;
}

export type ProgrammeConfigMap = Record<ChannelId, ChannelProgrammeConfig>;

const PROGRAMME_STORAGE_KEY = 'raytv_programme_config_v1';

export function createDefaultChannelConfig(): ChannelProgrammeConfig {
  return {
    mode: 'auto',
    customQueue: [],
    disabledShows: [],
    extraShows: [],
    shuffleNonce: 0,
    manualOffsetSec: 0,
  };
}

export function createDefaultProgrammeConfigMap(): ProgrammeConfigMap {
  return {
    'ray-prime': createDefaultChannelConfig(),
    'ray-toons': createDefaultChannelConfig(),
    'solar-plex': createDefaultChannelConfig(),
    'ray-action': createDefaultChannelConfig(),
    'ray-holiday': createDefaultChannelConfig(),
  };
}

export function loadProgrammeConfigs(): ProgrammeConfigMap {
  const defaults = createDefaultProgrammeConfigMap();
  try {
    const raw = localStorage.getItem(PROGRAMME_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProgrammeConfigMap>;
    for (const ch of CHANNELS) {
      if (parsed[ch.id]) {
        defaults[ch.id] = {
          ...createDefaultChannelConfig(),
          ...parsed[ch.id],
        };
      }
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export function saveProgrammeConfigs(map: ProgrammeConfigMap): void {
  try {
    localStorage.setItem(PROGRAMME_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function ensureCustomQueue(
  config: ChannelProgrammeConfig,
  effectiveQueue: MediaItem[]
): MediaItem[] {
  if (config.mode === 'custom' && config.customQueue.length > 0) {
    return [...config.customQueue];
  }
  return [...effectiveQueue];
}

export function moveSlot(
  queue: MediaItem[],
  index: number,
  direction: -1 | 1
): MediaItem[] {
  const nextIndex = index + direction;
  if (
    index < 0 ||
    index >= queue.length ||
    nextIndex < 0 ||
    nextIndex >= queue.length
  ) {
    return queue;
  }
  const copy = [...queue];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, moved);
  return copy;
}

export function removeSlot(queue: MediaItem[], index: number): MediaItem[] {
  if (index < 0 || index >= queue.length) return queue;
  const copy = [...queue];
  copy.splice(index, 1);
  return copy;
}

export function insertSlotNext(
  queue: MediaItem[],
  activeIndex: number,
  item: MediaItem
): MediaItem[] {
  const insertAt =
    activeIndex >= 0 && activeIndex < queue.length
      ? activeIndex + 1
      : queue.length;
  const copy = [...queue];
  copy.splice(insertAt, 0, item);
  return copy;
}

export function appendSlot(queue: MediaItem[], item: MediaItem): MediaItem[] {
  return [...queue, item];
}

/**
 * Compute `manualOffsetSec` so that at `nowMs`, `getActiveSlot` lands right at
 * the start of the video (`BUMPER_DURATION_SEC` seconds into `playlist[targetIndex]`).
 */
export function computeManualOffsetToAirSlotNow(
  channel: ChannelDefinition,
  playlist: MediaItem[],
  targetIndex: number,
  nowMs: number
): number {
  if (playlist.length === 0 || targetIndex < 0 || targetIndex >= playlist.length) {
    return 0;
  }
  let targetStartSec = 0;
  let cycleDurationSec = 0;
  for (let i = 0; i < playlist.length; i++) {
    const slotDur = BUMPER_DURATION_SEC + playlist[i].durationSec;
    if (i < targetIndex) {
      targetStartSec += slotDur;
    }
    cycleDurationSec += slotDur;
  }
  if (cycleDurationSec <= 0) return 0;

  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  const secondsSinceMidnight = (nowMs - d.getTime()) / 1000;

  // Desired cycle position: right past the opening bumper (video starts at 0:00)
  const desiredCyclePos = targetStartSec + BUMPER_DURATION_SEC + 0.5;
  const currentWithoutManual = secondsSinceMidnight + channel.dayOffsetSec;
  const rawDelta = desiredCyclePos - (currentWithoutManual % cycleDurationSec);
  const normalizedDelta =
    ((rawDelta % cycleDurationSec) + cycleDurationSec) % cycleDurationSec;

  return Math.round(normalizedDelta);
}
