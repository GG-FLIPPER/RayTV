import { CHANNELS } from '../data/channels';
import { getMediaItemById } from '../data/mediaCatalog';
import type {
  ChannelDefinition,
  ChannelId,
  EpgSlotEntry,
  MediaItem,
  ScheduledSlot,
} from '../types/broadcast';

export const BUMPER_DURATION_SEC = 10;
export const UP_NEXT_WINDOW_START_SEC = 45;
export const UP_NEXT_WINDOW_END_SEC = 5;

export function getVisibleChannels(holidayEnabled: boolean): ChannelDefinition[] {
  return holidayEnabled
    ? CHANNELS
    : CHANNELS.filter((channel) => !channel.isHolidayOnly);
}

export function resolveSafeChannelId(
  currentId: ChannelId,
  holidayEnabled: boolean
): ChannelId {
  const visible = getVisibleChannels(holidayEnabled);
  if (visible.some((ch) => ch.id === currentId)) {
    return currentId;
  }
  return visible[0]?.id ?? 'ray-prime';
}

interface PlaylistBlock {
  program: MediaItem;
  startOffsetSec: number;
  slotDurationSec: number;
}

function resolvePlaylistItems(
  channel: ChannelDefinition,
  overridePlaylist?: MediaItem[]
): MediaItem[] {
  if (overridePlaylist && overridePlaylist.length > 0) {
    return overridePlaylist;
  }
  return channel.playlistIds.map(getMediaItemById);
}

function buildPlaylistCycle(
  channel: ChannelDefinition,
  overridePlaylist?: MediaItem[]
): {
  blocks: PlaylistBlock[];
  cycleDurationSec: number;
} {
  const items = resolvePlaylistItems(channel, overridePlaylist);
  let cursor = 0;
  const blocks: PlaylistBlock[] = items.map((program) => {
    const slotDurationSec = BUMPER_DURATION_SEC + program.durationSec;
    const block: PlaylistBlock = {
      program,
      startOffsetSec: cursor,
      slotDurationSec,
    };
    cursor += slotDurationSec;
    return block;
  });

  return { blocks, cycleDurationSec: cursor };
}

function getLocalMidnightMs(nowMs: number): number {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getActiveSlot(
  channel: ChannelDefinition,
  nowMs: number,
  overridePlaylist?: MediaItem[],
  extraOffsetSec = 0
): ScheduledSlot {
  const midnightMs = getLocalMidnightMs(nowMs);
  const secondsSinceMidnight = (nowMs - midnightMs) / 1000;
  const { blocks, cycleDurationSec } = buildPlaylistCycle(
    channel,
    overridePlaylist
  );

  const totalOffsetSec = channel.dayOffsetSec + extraOffsetSec;
  const shiftedSec = secondsSinceMidnight + totalOffsetSec;
  const cycleIndex = Math.floor(shiftedSec / cycleDurationSec);
  const cyclePosSec =
    ((shiftedSec % cycleDurationSec) + cycleDurationSec) % cycleDurationSec;

  let activeIdx = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (
      cyclePosSec >= b.startOffsetSec &&
      cyclePosSec < b.startOffsetSec + b.slotDurationSec
    ) {
      activeIdx = i;
      break;
    }
  }

  const currentBlock = blocks[activeIdx];
  const nextBlock = blocks[(activeIdx + 1) % blocks.length];

  const elapsedSec = cyclePosSec - currentBlock.startOffsetSec;
  const remainingSec = Math.max(0, currentBlock.slotDurationSec - elapsedSec);

  const slotStartSecFromMidnight =
    cycleIndex * cycleDurationSec +
    currentBlock.startOffsetSec -
    totalOffsetSec;

  const slotStartMs = Math.round(midnightMs + slotStartSecFromMidnight * 1000);
  const slotEndMs = Math.round(
    slotStartMs + currentBlock.slotDurationSec * 1000
  );

  const isPlayingBumper = elapsedSec < BUMPER_DURATION_SEC;
  const rawProgramElapsed = Math.max(0, elapsedSec - BUMPER_DURATION_SEC);
  const videoSeekSec =
    (currentBlock.program.clipStart ?? 0) +
    Math.min(
      rawProgramElapsed,
      Math.max(0, currentBlock.program.durationSec - 1)
    );

  const showUpNextOverlay =
    !isPlayingBumper &&
    remainingSec <= UP_NEXT_WINDOW_START_SEC &&
    remainingSec > UP_NEXT_WINDOW_END_SEC;

  return {
    channelId: channel.id,
    program: currentBlock.program,
    nextProgram: nextBlock.program,
    slotStartMs,
    slotEndMs,
    nextSlotStartMs: slotEndMs,
    elapsedSec,
    remainingSec,
    slotDurationSec: currentBlock.slotDurationSec,
    videoSeekSec,
    isPlayingBumper,
    showUpNextOverlay,
  };
}

export function getChannelEPG(
  channel: ChannelDefinition,
  nowMs: number,
  windowHours = 3,
  overridePlaylist?: MediaItem[],
  extraOffsetSec = 0
): EpgSlotEntry[] {
  const windowStartMs = nowMs - 30 * 60 * 1000;
  const windowEndMs = nowMs + windowHours * 60 * 60 * 1000;
  const midnightMs = getLocalMidnightMs(nowMs);
  const { blocks, cycleDurationSec } = buildPlaylistCycle(
    channel,
    overridePlaylist
  );
  const totalOffsetSec = channel.dayOffsetSec + extraOffsetSec;

  const startShiftedSec =
    (windowStartMs - midnightMs) / 1000 + totalOffsetSec;
  const startCycle = Math.floor(startShiftedSec / cycleDurationSec) - 1;

  const entries: EpgSlotEntry[] = [];
  let cycle = startCycle;
  let guard = 0;

  while (guard < 60) {
    guard++;
    let addedAfterEnd = false;

    for (const block of blocks) {
      const slotStartMs = Math.round(
        midnightMs +
          (cycle * cycleDurationSec + block.startOffsetSec - totalOffsetSec) *
            1000
      );
      const slotEndMs = Math.round(slotStartMs + block.slotDurationSec * 1000);

      if (slotEndMs <= windowStartMs) {
        continue;
      }
      if (slotStartMs >= windowEndMs) {
        addedAfterEnd = true;
        break;
      }

      entries.push({
        channelId: channel.id,
        program: block.program,
        slotStartMs,
        slotEndMs,
        isCurrent: nowMs >= slotStartMs && nowMs < slotEndMs,
      });
    }

    if (addedAfterEnd) {
      break;
    }
    cycle++;
  }

  return entries;
}

export interface DailySchedulePreviewRow {
  index: number;
  program: MediaItem;
  slotStartMs: number;
  slotEndMs: number;
  isCurrent: boolean;
  isNext: boolean;
}

/**
 * Returns every slot in the active cycle with its scheduled start/end times
 * relative to the current broadcast cycle, for the Daily Programme Editor.
 */
export function getDailySchedulePreview(
  channel: ChannelDefinition,
  nowMs: number,
  playlist: MediaItem[],
  extraOffsetSec = 0
): DailySchedulePreviewRow[] {
  const midnightMs = getLocalMidnightMs(nowMs);
  const { blocks, cycleDurationSec } = buildPlaylistCycle(channel, playlist);
  if (blocks.length === 0) return [];

  const totalOffsetSec = channel.dayOffsetSec + extraOffsetSec;
  const secondsSinceMidnight = (nowMs - midnightMs) / 1000;
  const shiftedSec = secondsSinceMidnight + totalOffsetSec;
  const cycleIndex = Math.floor(shiftedSec / cycleDurationSec);
  const cyclePosSec =
    ((shiftedSec % cycleDurationSec) + cycleDurationSec) % cycleDurationSec;

  let activeIdx = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (
      cyclePosSec >= b.startOffsetSec &&
      cyclePosSec < b.startOffsetSec + b.slotDurationSec
    ) {
      activeIdx = i;
      break;
    }
  }
  const nextIdx = (activeIdx + 1) % blocks.length;

  return blocks.map((block, index) => {
    const slotStartMs = Math.round(
      midnightMs +
        (cycleIndex * cycleDurationSec +
          block.startOffsetSec -
          totalOffsetSec) *
          1000
    );
    const slotEndMs = Math.round(slotStartMs + block.slotDurationSec * 1000);
    return {
      index,
      program: block.program,
      slotStartMs,
      slotEndMs,
      isCurrent: index === activeIdx,
      isNext: index === nextIdx,
    };
  });
}

export function formatClockTime(ms: number): string {
  const date = new Date(ms);
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${h12}:${minutes} ${ampm}`;
}

export function formatDuration(totalSec: number): string {
  const mins = Math.max(1, Math.round(totalSec / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}
