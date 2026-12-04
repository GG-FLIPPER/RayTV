import { CHANNELS } from '../../data/channels';
import { getMediaItemById } from '../../data/mediaCatalog';
import {
  CHANNEL_LINEUPS,
  HOLIDAY_KEYWORDS,
  type ShowSeed,
} from '../../data/showLineup';
import type { ChannelId, MediaItem } from '../../types/broadcast';
import type {
  ChannelProgrammeConfig,
  ProgrammeConfigMap,
} from '../programmeStore';
import { discoverArchiveForSeed } from './archiveDiscovery';
import { hashString, mapWithConcurrency, normalize, seededRandom } from './text';
import {
  discoverYoutubeForSeed,
  fetchYoutubePlaylistItems,
} from './youtubeDiscovery';

export type DiscoveredPoolByShow = Record<string, MediaItem[]>;

const POOL_CACHE_KEY = 'raytv_discovered_pool_v2';
const POOL_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

interface CachedPool {
  savedAt: number;
  byShow: DiscoveredPoolByShow;
  playlistByChannel?: Partial<Record<ChannelId, MediaItem[]>>;
}

export interface DiscoverySnapshot {
  byShow: DiscoveredPoolByShow;
  playlistByChannel: Partial<Record<ChannelId, MediaItem[]>>;
}

export function loadCachedDiscovery(): DiscoverySnapshot {
  try {
    const raw = localStorage.getItem(POOL_CACHE_KEY);
    if (!raw) return { byShow: {}, playlistByChannel: {} };
    const parsed = JSON.parse(raw) as CachedPool;
    if (Date.now() - parsed.savedAt > POOL_CACHE_TTL_MS) {
      return { byShow: {}, playlistByChannel: {} };
    }
    return {
      byShow: parsed.byShow ?? {},
      playlistByChannel: parsed.playlistByChannel ?? {},
    };
  } catch {
    return { byShow: {}, playlistByChannel: {} };
  }
}

export function saveCachedDiscovery(snapshot: DiscoverySnapshot): void {
  try {
    const payload: CachedPool = {
      savedAt: Date.now(),
      byShow: snapshot.byShow,
      playlistByChannel: snapshot.playlistByChannel,
    };
    localStorage.setItem(POOL_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Pool can be large; store trimmed top episodes per show on quota hit
    try {
      const trimmed: DiscoveredPoolByShow = {};
      for (const [k, list] of Object.entries(snapshot.byShow)) {
        trimmed[k] = list.slice(0, 24);
      }
      localStorage.setItem(
        POOL_CACHE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          byShow: trimmed,
          playlistByChannel: snapshot.playlistByChannel,
        })
      );
    } catch {
      // Ignore persistent storage errors
    }
  }
}

export function clearDiscoveryCache(): void {
  try {
    localStorage.removeItem(POOL_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getLocalDaySeed(nowMs: number): string {
  const d = new Date(nowMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getChannelSeeds(
  channelId: ChannelId,
  config?: ChannelProgrammeConfig
): ShowSeed[] {
  const base = CHANNEL_LINEUPS[channelId] ?? [];
  const extra = config?.extraShows ?? [];
  const seen = new Set<string>();
  const combined: ShowSeed[] = [];
  for (const s of [...base, ...extra]) {
    const key = normalize(s.title);
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(s);
    }
  }
  return combined;
}

/**
 * Scan all discovered non-holiday cartoon episodes for holiday/Christmas
 * keywords (e.g. SpongeBob "Christmas Who?", Billy & Mandy "Save Christmas")
 * so CH 25 RayTV Holiday mixes cartoon Christmas episodes with specials.
 */
export function harvestHolidayEpisodes(
  byShow: DiscoveredPoolByShow
): MediaItem[] {
  const harvested: MediaItem[] = [];
  const seen = new Set<string>();
  for (const list of Object.values(byShow)) {
    for (const item of list) {
      if (item.tmdbType !== 'tv') continue;
      const text = `${item.episodeTitle ?? ''} ${item.src}`;
      if (HOLIDAY_KEYWORDS.test(text) && !seen.has(item.id)) {
        seen.add(item.id);
        harvested.push(item);
      }
    }
  }
  return harvested;
}

function dedupeItems(items: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  const out: MediaItem[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/**
 * Build a realistic daily linear TV lineup for a channel:
 * - Custom mode: returns the user's edited queue (minus any broken streams)
 * - Auto mode: round-robin interleaves across enabled shows, advancing through
 *   each series by calendar day + shuffleNonce so every day feels like real TV.
 */
export function buildDailyChannelLineup(
  channelId: ChannelId,
  snapshot: DiscoverySnapshot,
  config: ChannelProgrammeConfig,
  daySeedStr: string,
  brokenIds: ReadonlySet<string> = new Set()
): MediaItem[] {
  const channelDef = CHANNELS.find((c) => c.id === channelId) ?? CHANNELS[0];
  const bootstrap = channelDef.playlistIds
    .map((id) => {
      try {
        return getMediaItemById(id);
      } catch {
        return null;
      }
    })
    .filter((i): i is MediaItem => Boolean(i));

  // Custom edited queue takes priority
  if (config.mode === 'custom' && config.customQueue.length > 0) {
    const filtered = config.customQueue.filter((i) => !brokenIds.has(i.id));
    if (filtered.length > 0) return filtered;
  }

  const disabledSet = new Set(config.disabledShows.map(normalize));
  const seeds = getChannelSeeds(channelId, config).filter(
    (s) => !disabledSet.has(normalize(s.title))
  );

  const dayHash = hashString(`${channelId}:${daySeedStr}:${config.shuffleNonce}`);
  const rng = seededRandom(dayHash);

  // Build per-show rotated queues
  const showBuckets: MediaItem[][] = [];

  for (const seed of seeds) {
    const showKey = normalize(seed.title);
    const discovered = snapshot.byShow[showKey] ?? [];
    const staticForShow = bootstrap.filter(
      (b) => normalize(b.title) === showKey
    );
    const merged = dedupeItems([...discovered, ...staticForShow]).filter(
      (item) => !brokenIds.has(item.id)
    );
    if (merged.length === 0) continue;

    // Rotate starting episode deterministically by day + shuffleNonce
    const offset =
      (hashString(`${daySeedStr}:${showKey}`) + config.shuffleNonce * 3) %
      merged.length;
    const rotated = [...merged.slice(offset), ...merged.slice(0, offset)];
    const cap = seed.kind === 'movie' ? 2 : 8;
    showBuckets.push(rotated.slice(0, cap));
  }

  // Always mix in verified bootstrap YouTube Live streams & standalone YouTube cartoon videos for this channel
  const seedKeySet = new Set(seeds.map((s) => normalize(s.title)));
  const extraYoutubeBootstrap = bootstrap.filter(
    (b) =>
      b.sourceType === 'youtube' &&
      !brokenIds.has(b.id) &&
      !disabledSet.has(normalize(b.title)) &&
      (b.isLive || !seedKeySet.has(normalize(b.title)))
  );
  if (extraYoutubeBootstrap.length > 0) {
    showBuckets.push(extraYoutubeBootstrap);
  }

  // Add harvested holiday episodes to CH 25
  if (channelId === 'ray-holiday') {
    const holidayCartoons = harvestHolidayEpisodes(snapshot.byShow).filter(
      (item) => !brokenIds.has(item.id)
    );
    if (holidayCartoons.length > 0) {
      const offset = dayHash % holidayCartoons.length;
      const rotated = [
        ...holidayCartoons.slice(offset),
        ...holidayCartoons.slice(0, offset),
      ];
      showBuckets.push(rotated.slice(0, 10));
    }
  }

  // Include user-imported YouTube playlist videos for this channel
  const ytPlaylistItems = (snapshot.playlistByChannel[channelId] ?? []).filter(
    (item) => !brokenIds.has(item.id)
  );
  if (ytPlaylistItems.length > 0) {
    showBuckets.push(ytPlaylistItems.slice(0, 12));
  }

  // Shuffle show order for the day so channels vary organically
  const orderedBuckets = [...showBuckets];
  for (let i = orderedBuckets.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [orderedBuckets[i], orderedBuckets[j]] = [
      orderedBuckets[j],
      orderedBuckets[i],
    ];
  }

  // Round-robin interleave so no single show plays 10x in a row
  const interleaved: MediaItem[] = [];
  const maxDepth = orderedBuckets.reduce(
    (max, bucket) => Math.max(max, bucket.length),
    0
  );
  for (let round = 0; round < maxDepth; round++) {
    for (const bucket of orderedBuckets) {
      if (bucket[round]) {
        interleaved.push(bucket[round]);
      }
    }
  }

  const finalQueue = dedupeItems(interleaved);
  if (finalQueue.length > 0) {
    return finalQueue;
  }

  // Guaranteed fallback to bootstrap items (even if user disabled all seeds)
  const fallbackBootstrap = bootstrap.filter((i) => !brokenIds.has(i.id));
  return fallbackBootstrap.length > 0 ? fallbackBootstrap : bootstrap;
}

function parseCustomPlaylistLines(
  raw: string
): Array<{ channelId: ChannelId; playlist: string }> {
  const out: Array<{ channelId: ChannelId; playlist: string }> = [];
  const byNumber = new Map(CHANNELS.map((c) => [c.number, c.id]));
  const byId = new Set<string>(CHANNELS.map((c) => c.id));

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      const chToken = parts[0].replace(/^ch/i, '').padStart(2, '0');
      const channelId =
        byNumber.get(chToken) ??
        (byId.has(parts[0]) ? (parts[0] as ChannelId) : 'ray-prime');
      out.push({ channelId, playlist: parts.slice(1).join(' ') });
    } else {
      out.push({ channelId: 'ray-prime', playlist: parts[0] });
    }
  }
  return out;
}

export interface DiscoveryProgress {
  done: number;
  total: number;
  totalItems: number;
  activeLabel: string;
}

export async function runFullDiscovery(
  configs: ProgrammeConfigMap,
  customYoutubePlaylists: string,
  initialSnapshot: DiscoverySnapshot,
  onUpdate: (snapshot: DiscoverySnapshot, progress: DiscoveryProgress) => void,
  signal?: AbortSignal
): Promise<DiscoverySnapshot> {
  const byShow: DiscoveredPoolByShow = { ...initialSnapshot.byShow };
  const playlistByChannel: Partial<Record<ChannelId, MediaItem[]>> = {
    ...initialSnapshot.playlistByChannel,
  };

  // Deduplicate all ShowSeeds across channels + user extraShows
  const uniqueSeeds: ShowSeed[] = [];
  const seenShow = new Set<string>();
  for (const ch of CHANNELS) {
    for (const seed of getChannelSeeds(ch.id, configs[ch.id])) {
      const key = normalize(seed.title);
      if (!seenShow.has(key)) {
        seenShow.add(key);
        uniqueSeeds.push(seed);
      }
    }
  }

  const customPlaylists = parseCustomPlaylistLines(customYoutubePlaylists);

  const totalTasks = uniqueSeeds.length + customPlaylists.length;
  let completed = 0;

  const countTotalItems = () =>
    Object.values(byShow).reduce((acc, list) => acc + list.length, 0) +
    Object.values(playlistByChannel).reduce(
      (acc, list) => acc + (list?.length ?? 0),
      0
    );

  await mapWithConcurrency(uniqueSeeds, 3, async (seed) => {
    if (signal?.aborted) return;
    const key = normalize(seed.title);
    const [archiveItems, ytItems] = await Promise.all([
      discoverArchiveForSeed(seed, signal).catch(() => []),
      discoverYoutubeForSeed(seed, signal).catch(() => []),
    ]);

    const merged = dedupeItems([...archiveItems, ...ytItems]);
    if (merged.length > 0) {
      byShow[key] = merged;
    }

    completed++;
    const nextSnapshot: DiscoverySnapshot = {
      byShow: { ...byShow },
      playlistByChannel: { ...playlistByChannel },
    };
    onUpdate(nextSnapshot, {
      done: completed,
      total: totalTasks,
      totalItems: countTotalItems(),
      activeLabel: seed.title,
    });
  });

  if (customPlaylists.length > 0 && !signal?.aborted) {
    for (const entry of customPlaylists) {
      if (signal?.aborted) break;
      const items = await fetchYoutubePlaylistItems(
        entry.playlist,
        undefined,
        signal
      ).catch(() => []);
      if (items.length > 0) {
        const prev = playlistByChannel[entry.channelId] ?? [];
        playlistByChannel[entry.channelId] = dedupeItems([...prev, ...items]);
      }
      completed++;
      const nextSnapshot: DiscoverySnapshot = {
        byShow: { ...byShow },
        playlistByChannel: { ...playlistByChannel },
      };
      onUpdate(nextSnapshot, {
        done: completed,
        total: totalTasks,
        totalItems: countTotalItems(),
        activeLabel: 'YouTube Playlist',
      });
    }
  }

  const finalSnapshot: DiscoverySnapshot = { byShow, playlistByChannel };
  saveCachedDiscovery(finalSnapshot);
  return finalSnapshot;
}
