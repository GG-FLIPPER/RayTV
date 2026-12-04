import { describe, expect, it } from 'vitest';
import { getChannelById } from '../../data/channels';
import type { MediaItem } from '../../types/broadcast';
import {
  BUMPER_DURATION_SEC,
  getActiveSlot,
  getChannelEPG,
  getVisibleChannels,
  resolveSafeChannelId,
} from '../scheduleEngine';

function makeLocalTime(hour: number, minute: number, second = 0): number {
  const d = new Date(2026, 11, 1, hour, minute, second, 0);
  return d.getTime();
}

describe('scheduleEngine', () => {
  it('computes deterministic wall-clock slots across the day (00:00, 14:25, 23:59)', () => {
    const channel = getChannelById('ray-prime');
    const times = [
      makeLocalTime(0, 0, 0),
      makeLocalTime(14, 25, 0),
      makeLocalTime(23, 59, 0),
    ];

    for (const ts of times) {
      const a = getActiveSlot(channel, ts);
      const b = getActiveSlot(channel, ts);
      expect(a).toEqual(b);
      expect(a.slotStartMs).toBeLessThanOrEqual(ts);
      expect(a.slotEndMs).toBeGreaterThan(ts);
      expect(a.videoSeekSec).toBeGreaterThanOrEqual(a.program.clipStart ?? 0);
    }
  });

  it('activates opening station bumper for the first 10 seconds and seeks accurately afterward', () => {
    const channel = getChannelById('ray-prime');
    const atBumperStart = getActiveSlot(channel, makeLocalTime(0, 0, 3));
    expect(atBumperStart.isPlayingBumper).toBe(true);
    expect(atBumperStart.videoSeekSec).toBe(0);
    expect(atBumperStart.showUpNextOverlay).toBe(false);

    const midProgram = getActiveSlot(channel, makeLocalTime(0, 2, 10));
    expect(midProgram.isPlayingBumper).toBe(false);
    // 130s elapsed - 10s bumper = 120s seek offset
    expect(midProgram.videoSeekSec).toBeCloseTo(120, 1);
  });

  it('respects clipStart offsets on sliced custom/archival blocks', () => {
    const channel = getChannelById('ray-prime');
    const slicedItem: MediaItem = {
      id: 'sliced-test',
      title: 'Test Show',
      sourceType: 'archive',
      src: 'https://archive.org/download/test/test.mp4',
      clipStart: 1800,
      durationSec: 1200,
      tmdbId: 387,
      tmdbType: 'tv',
      releaseYear: 2001,
      ageRating: 'TV-Y7',
    };

    const slot = getActiveSlot(
      channel,
      makeLocalTime(0, 0, BUMPER_DURATION_SEC + 25),
      [slicedItem]
    );
    expect(slot.isPlayingBumper).toBe(false);
    expect(slot.videoSeekSec).toBeCloseTo(1825, 1);
  });

  it('triggers showUpNextOverlay exclusively during the final 45s..5s window', () => {
    const channel = getChannelById('ray-prime');
    const firstSlot = getActiveSlot(channel, makeLocalTime(0, 1, 0));

    const inWindow = getActiveSlot(channel, firstSlot.slotEndMs - 30_000);
    expect(inWindow.showUpNextOverlay).toBe(true);

    const tooClose = getActiveSlot(channel, firstSlot.slotEndMs - 2_000);
    expect(tooClose.showUpNextOverlay).toBe(false);

    const tooEarly = getActiveSlot(channel, firstSlot.slotEndMs - 90_000);
    expect(tooEarly.showUpNextOverlay).toBe(false);
  });

  it('hides Holiday channel (CH 25) and safely falls back to ray-prime when holidayEnabled is false', () => {
    const withHoliday = getVisibleChannels(true);
    const withoutHoliday = getVisibleChannels(false);

    expect(withHoliday.some((c) => c.id === 'ray-holiday')).toBe(true);
    expect(withoutHoliday.some((c) => c.id === 'ray-holiday')).toBe(false);
    expect(resolveSafeChannelId('ray-holiday', true)).toBe('ray-holiday');
    expect(resolveSafeChannelId('ray-holiday', false)).toBe('ray-prime');
  });

  it('builds a contiguous EPG schedule with exactly one live current slot', () => {
    const channel = getChannelById('ray-holiday');
    const now = makeLocalTime(14, 30, 0);
    const entries = getChannelEPG(channel, now, 3);

    expect(entries.length).toBeGreaterThan(2);
    const currentEntries = entries.filter((e) => e.isCurrent);
    expect(currentEntries).toHaveLength(1);
    expect(currentEntries[0].slotStartMs).toBeLessThanOrEqual(now);
    expect(currentEntries[0].slotEndMs).toBeGreaterThan(now);
  });
});
