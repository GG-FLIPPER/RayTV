import { afterEach, describe, expect, it, vi } from 'vitest';
import { getChannelById } from '../../data/channels';
import type { ShowSeed } from '../../data/showLineup';
import type { MediaItem } from '../../types/broadcast';
import {
  buildArchiveDownloadUrl,
  extractArchiveEpisodesFromMetadata,
} from '../discovery/archiveDiscovery';
import {
  buildDailyChannelLineup,
  harvestHolidayEpisodes,
  type DiscoverySnapshot,
} from '../discovery/dailyProgrammer';
import {
  cleanEpisodeTitle,
  isJunk,
  normalize,
  parseEpisodeMarker,
  prefixNamesOtherShow,
} from '../discovery/text';
import {
  extractYoutubeVideoId,
  isYoutubeLiveUrl,
  searchYoutubeCustom,
} from '../discovery/youtubeDiscovery';
import {
  computeManualOffsetToAirSlotNow,
  createDefaultChannelConfig,
  insertSlotNext,
  moveSlot,
  removeSlot,
} from '../programmeStore';
import { getActiveSlot } from '../scheduleEngine';

function makeEpisode(
  id: string,
  title: string,
  episodeTitle: string,
  durationSec = 1320
): MediaItem {
  return {
    id,
    title,
    episodeTitle,
    sourceType: 'archive',
    src: `https://archive.org/download/test/${id}.mp4`,
    durationSec,
    tmdbId: 387,
    tmdbType: 'tv',
    releaseYear: 2001,
    ageRating: 'TV-Y7',
    origin: 'archive',
  };
}

describe('discovery text & Archive.org filtering', () => {
  it('rejects bumpers, promos, and WOC block tapes while keeping real episodes', () => {
    expect(isJunk('Cartoon Network City COMPLETE Bumper Archive.mp4')).toBe(true);
    expect(isJunk('Kids WB 2001-2003 DVD WOC Recordings.mp4')).toBe(true);
    expect(isJunk('SpongeBob Official Trailer.mp4')).toBe(true);

    expect(isJunk('SpongeBob SquarePants S01E05 Block Party.mp4')).toBe(false);
    expect(isJunk('The Fairly OddParents 1x02 The Clip Show.mp4')).toBe(false);
  });

  it('detects cross-show files inside mixed Archive.org collections', () => {
    expect(
      prefixNamesOtherShow('Lilo & Stitch The Series S2E19 Rufus.mp4', [
        'Kim Possible',
      ])
    ).toBe(true);
    expect(prefixNamesOtherShow('S1E01 Crush.ia.mp4', ['Kim Possible'])).toBe(
      false
    );
    expect(
      prefixNamesOtherShow('Kim Possible S01E02 Sink or Swim.mp4', [
        'Kim Possible',
      ])
    ).toBe(false);
  });

  it('parses SxxEyy, 1x02, and 01,02 markers and extracts clean episode titles', () => {
    expect(parseEpisodeMarker('Courage - 01x02 - Cajun Granny Stew.mp4')).toMatchObject({
      season: 1,
      episode: 2,
    });
    expect(
      parseEpisodeMarker('Powerpuff Girls - 01,03 - Octi Evil.mp4')
    ).toMatchObject({
      season: 1,
      episode: 3,
    });
    expect(
      cleanEpisodeTitle('Courage the Cowardly Dog - 01x02 - Cajun Granny Stew.mp4', [
        'Courage the Cowardly Dog',
      ])
    ).toBe('Cajun Granny Stew');
  });

  it('prefers .ia.mp4 H.264 derivatives, skips x265/HEVC, and drops cross-show files', () => {
    const seed: ShowSeed = {
      title: 'Kim Possible',
      kind: 'series',
      year: 2002,
      tmdbId: 1869,
      tmdbType: 'tv',
      minSec: 900,
      maxSec: 1680,
      ageRating: 'TV-Y7',
    };

    const candidates = extractArchiveEpisodesFromMetadata(
      'kim-possible-complete-show',
      {
        files: [
          { name: 'Lilo & Stitch The Series S2E19 Rufus.mp4', length: '1270' },
          { name: 'Kim Possible S01E01 Crush.x265.mp4', length: '1306' },
          { name: 'S1E01 Crush.mp4', length: '1306' },
          { name: 'S1E01 Crush.ia.mp4', length: '1306' },
          { name: 'Kim Possible Bumper Promo.mp4', length: '1200' },
        ],
      },
      seed
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0].item.src).toBe(
      buildArchiveDownloadUrl('kim-possible-complete-show', 'S1E01 Crush.ia.mp4')
    );
    expect(candidates[0].item.episodeTitle).toBe('S01E01 • Crush');
    expect(candidates[0].item.tmdbId).toBe(1869);
  });
});

describe('dailyProgrammer & programmeStore', () => {
  it('interleaves shows round-robin, excludes disabledShows & brokenIds, and harvests holiday episodes', () => {
    const snapshot: DiscoverySnapshot = {
      byShow: {
        [normalize('SpongeBob SquarePants')]: [
          makeEpisode('sb-1', 'SpongeBob SquarePants', 'S01E01 • Help Wanted'),
          makeEpisode('sb-2', 'SpongeBob SquarePants', 'S02E08 • Christmas Who?'),
          makeEpisode('sb-3', 'SpongeBob SquarePants', 'S01E03 • Jellyfishing'),
        ],
        [normalize('The Fairly OddParents')]: [
          makeEpisode('fop-1', 'The Fairly OddParents', 'S01E01 • Big Problem'),
          makeEpisode('fop-2', 'The Fairly OddParents', 'S01E02 • Spaced Out'),
        ],
        [normalize('Invader Zim')]: [
          makeEpisode('zim-1', 'Invader Zim', 'S01E01 • Nightmare Begins'),
        ],
      },
      playlistByChannel: {},
    };

    // Harvested holiday episodes should find SpongeBob's Christmas episode
    const holidayEps = harvestHolidayEpisodes(snapshot.byShow);
    expect(holidayEps.map((e) => e.id)).toContain('sb-2');

    const cfg = {
      ...createDefaultChannelConfig(),
      disabledShows: ['Invader Zim'],
    };
    const lineup = buildDailyChannelLineup(
      'ray-prime',
      snapshot,
      cfg,
      '2026-12-04',
      new Set(['sb-3'])
    );

    expect(lineup.some((i) => i.title === 'Invader Zim')).toBe(false);
    expect(lineup.some((i) => i.id === 'sb-3')).toBe(false);
    // First two items should come from two different shows (interleaved)
    expect(lineup[0].title).not.toBe(lineup[1].title);
  });

  it('reorders, removes, inserts Up Next, and airs any chosen slot immediately', () => {
    const ch = getChannelById('ray-prime');
    const a = makeEpisode('a', 'SpongeBob SquarePants', 'S01E01', 1200);
    const b = makeEpisode('b', 'The Fairly OddParents', 'S01E01', 1200);
    const c = makeEpisode('c', 'Invader Zim', 'S01E01', 1200);
    const d = makeEpisode('d', 'Kim Possible', 'S01E01', 1200);

    const moved = moveSlot([a, b, c], 2, -1);
    expect(moved.map((i) => i.id)).toEqual(['a', 'c', 'b']);

    const removed = removeSlot(moved, 1);
    expect(removed.map((i) => i.id)).toEqual(['a', 'b']);

    const inserted = insertSlotNext(removed, 0, d);
    expect(inserted.map((i) => i.id)).toEqual(['a', 'd', 'b']);

    // Air slot index 2 ("b") right now
    const nowMs = new Date(2026, 11, 4, 15, 17, 22, 0).getTime();
    const offset = computeManualOffsetToAirSlotNow(ch, inserted, 2, nowMs);
    const active = getActiveSlot(ch, nowMs, inserted, offset);
    expect(active.program.id).toBe('b');
    expect(active.isPlayingBumper).toBe(false);
    expect(active.videoSeekSec).toBeLessThan(3);
  });
});

describe('YouTube live streams & regular videos discovery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts YouTube video IDs from watch, youtu.be, embed, shorts, and /live/ URLs', () => {
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=uCw3Cwa-oAc')).toBe('uCw3Cwa-oAc');
    expect(extractYoutubeVideoId('https://youtu.be/Y9QIkcXyT6k')).toBe('Y9QIkcXyT6k');
    expect(extractYoutubeVideoId('https://www.youtube.com/live/PKyeQMwQUWA?feature=share')).toBe('PKyeQMwQUWA');
    expect(isYoutubeLiveUrl('https://www.youtube.com/live/PKyeQMwQUWA')).toBe(true);
    expect(isYoutubeLiveUrl('https://www.youtube.com/watch?v=uCw3Cwa-oAc')).toBe(false);
  });

  it('allows official cartoon marathons & live marathons while rejecting bumpers', () => {
    expect(isJunk('🔴 LIVE! Classic Cartoons 24/7 MARATHON | Tom & Jerry')).toBe(false);
    expect(isJunk("SpongeBob's CLASSIC EPISODE Marathon | 240 Minute Compilation")).toBe(false);
    expect(isJunk('Cartoon Network City Bumper Compilation')).toBe(true);
  });

  it('parses both YouTube Live streams and regular videos via searchYoutubeCustom', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        items: [
          {
            videoId: 'PKyeQMwQUWA',
            title: '🔴 LIVE! Classic Cartoons Marathon',
            channelTitle: 'WB Kids',
            durationSec: 0,
            isLive: true,
          },
          {
            videoId: 'uCw3Cwa-oAc',
            title: 'The Fairly OddParents - You Doo / Just Desserts',
            channelTitle: 'The Fairly OddParents - Official',
            durationSec: 1445,
            isLive: false,
          },
          {
            videoId: 'shortClip12',
            title: 'Tiny 20s short',
            channelTitle: 'Random',
            durationSec: 20,
            isLive: false,
          },
        ],
      }),
    } as Response);

    const lives = await searchYoutubeCustom('cartoons', 'live');
    expect(lives).toHaveLength(1);
    expect(lives[0].isLive).toBe(true);
    expect(lives[0].durationSec).toBe(1800);

    const videos = await searchYoutubeCustom('Fairly OddParents', 'video');
    expect(videos.some((v) => v.src === 'uCw3Cwa-oAc' && !v.isLive)).toBe(true);
    expect(videos.some((v) => v.src === 'shortClip12')).toBe(false);
  });
});
