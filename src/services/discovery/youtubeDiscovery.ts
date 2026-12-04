import type { ShowSeed } from '../../data/showLineup';
import type { MediaItem } from '../../types/broadcast';
import {
  cleanEpisodeTitle,
  isJunk,
  matchesAnyTitle,
  parseEpisodeMarker,
  parseIsoDurationSec,
} from './text';

const LIVE_SIMULCAST_BLOCK_SEC = 1800; // 30-minute scheduled live block

export type YoutubeSearchMode = 'all' | 'live' | 'video' | 'episode' | 'movie';

async function youtubeApiRequest(
  endpoint: 'search' | 'videos' | 'playlistItems',
  params: URLSearchParams,
  signal?: AbortSignal
): Promise<Response> {
  params.set('endpoint', endpoint);
  return fetch(`/api/youtube?${params.toString()}`, { signal });
}

export function extractYoutubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const m = /\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/.exec(u.pathname);
    if (m) return m[1];
  } catch {
    // Not a URL
  }
  return null;
}

export function extractYoutubePlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (/^(PL|UU|OLAK|FL)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const list = u.searchParams.get('list');
    if (list && list.length >= 10) return list;
  } catch {
    // Not a URL
  }
  return null;
}

export function isYoutubeLiveUrl(input: string): boolean {
  return /youtube\.com\/live\//i.test(input);
}

interface YtVideoDetail {
  id: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    liveBroadcastContent?: string;
  };
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
}

interface ProxyYtItem {
  videoId: string;
  title: string;
  channelTitle: string;
  durationSec: number;
  isLive: boolean;
}

async function fetchYoutubeVideoDetails(
  videoIds: string[],
  signal?: AbortSignal
): Promise<YtVideoDetail[]> {
  if (videoIds.length === 0) return [];
  const params = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    id: videoIds.slice(0, 50).join(','),
  });
  const res = await youtubeApiRequest('videos', params, signal);
  if (!res.ok) return [];
  const json = (await res.json()) as { items?: YtVideoDetail[] };
  return json.items ?? [];
}

async function queryLocalYoutubeProxy(
  query: string,
  mode: 'live' | 'regular' | 'medium' | 'long',
  signal?: AbortSignal
): Promise<ProxyYtItem[]> {
  try {
    const params = new URLSearchParams({ q: query, mode });
    const res = await fetch(`/api/yt-search?${params.toString()}`, { signal });
    if (!res.ok) return [];
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return [];
    const json = (await res.json()) as { items?: ProxyYtItem[] };
    return Array.isArray(json.items) ? json.items : [];
  } catch {
    return [];
  }
}

function dedupeMedia(items: MediaItem[]): MediaItem[] {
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

function proxyItemToMediaItem(
  raw: ProxyYtItem,
  defaults: {
    showTitle?: string;
    tmdbId?: number;
    tmdbType?: 'tv' | 'movie';
    year?: number;
    ageRating?: string;
    aliases?: string[];
  } = {}
): MediaItem {
  const isLive = Boolean(raw.isLive);
  const marker = parseEpisodeMarker(raw.title);
  const names = defaults.showTitle
    ? [defaults.showTitle, ...(defaults.aliases ?? [])]
    : [];
  const cleaned = names.length > 0 ? cleanEpisodeTitle(raw.title, names) : '';
  const epCode = marker
    ? `S${String(marker.season).padStart(2, '0')}E${String(marker.episode).padStart(2, '0')}`
    : '';

  const title = defaults.showTitle ?? raw.title;
  const episodeTitle = isLive
    ? `🔴 LIVE • ${raw.title}${raw.channelTitle ? ` (${raw.channelTitle})` : ''}`
    : defaults.showTitle
    ? epCode && cleaned
      ? `${epCode} • ${cleaned}`
      : cleaned || raw.title
    : raw.channelTitle
    ? `${raw.channelTitle} • YouTube`
    : 'YouTube Video';

  return {
    id: `yt:${raw.videoId}`,
    title,
    episodeTitle,
    sourceType: 'youtube',
    src: raw.videoId,
    durationSec: isLive
      ? LIVE_SIMULCAST_BLOCK_SEC
      : Math.max(60, raw.durationSec || 600),
    tmdbId: defaults.tmdbId ?? 0,
    tmdbType:
      defaults.tmdbType ??
      (!isLive && raw.durationSec >= 3600 ? 'movie' : 'tv'),
    releaseYear: defaults.year ?? 2004,
    ageRating: defaults.ageRating ?? 'TV-Y7',
    season: marker?.season,
    episode: marker?.episode,
    origin: 'youtube',
    isLive,
  };
}

/**
 * Search YouTube Data API v3 for either live streams (`eventType=live`) or
 * regular videos/episodes/movies.
 */
async function searchYoutubeDataApi(
  query: string,
  opts: {
    isLiveQuery: boolean;
    videoDuration?: 'any' | 'medium' | 'long';
    minSec: number;
    maxSec: number;
    showFilterNames?: string[];
    defaults?: {
      showTitle?: string;
      tmdbId?: number;
      tmdbType?: 'tv' | 'movie';
      year?: number;
      ageRating?: string;
      aliases?: string[];
    };
  },
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: '15',
    q: query,
  });

  if (opts.isLiveQuery) {
    params.set('eventType', 'live');
  } else if (opts.videoDuration && opts.videoDuration !== 'any') {
    params.set('videoDuration', opts.videoDuration);
  }

  const searchRes = await youtubeApiRequest('search', params, signal);
  if (!searchRes.ok) return [];
  const searchJson = (await searchRes.json()) as {
    items?: Array<{ id?: { videoId?: string } }>;
  };

  const ids = (searchJson.items ?? [])
    .map((i) => i.id?.videoId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return [];

  const details = await fetchYoutubeVideoDetails(ids, signal);
  const results: MediaItem[] = [];

  for (const v of details) {
    if (v.status?.embeddable === false) continue;
    const rawTitle = v.snippet?.title ?? '';
    if (!rawTitle || isJunk(rawTitle)) continue;
    if (
      opts.showFilterNames &&
      opts.showFilterNames.length > 0 &&
      !matchesAnyTitle(rawTitle, opts.showFilterNames)
    ) {
      continue;
    }

    const isLive =
      opts.isLiveQuery || v.snippet?.liveBroadcastContent === 'live';
    const durationSec = isLive
      ? LIVE_SIMULCAST_BLOCK_SEC
      : parseIsoDurationSec(v.contentDetails?.duration ?? '');

    if (!isLive && (durationSec < opts.minSec || durationSec > opts.maxSec)) {
      continue;
    }

    results.push(
      proxyItemToMediaItem(
        {
          videoId: v.id,
          title: rawTitle,
          channelTitle: v.snippet?.channelTitle ?? '',
          durationSec,
          isLive,
        },
        opts.defaults
      )
    );
  }

  return results;
}

/**
 * Automated YouTube discovery for a show seed — discovers BOTH regular videos/
 * full episodes AND active 24/7 YouTube Live streams. Uses YouTube Data API v3
 * when a key is configured, or falls back to the keyless local Vite proxy.
 */
export async function discoverYoutubeForSeed(
  seed: ShowSeed,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const names = [seed.title, ...(seed.aliases ?? [])];
  const defaults = {
    showTitle: seed.title,
    tmdbId: seed.tmdbId,
    tmdbType: seed.tmdbType,
    year: seed.year,
    ageRating: seed.ageRating,
    aliases: seed.aliases,
  };

  const [regular, live] = await Promise.all([
    searchYoutubeDataApi(
      `${seed.title} ${seed.kind === 'movie' ? 'full movie' : 'episode'}`,
      {
        isLiveQuery: false,
        videoDuration: seed.kind === 'movie' ? 'long' : 'any',
        minSec: seed.kind === 'movie' ? seed.minSec : 180,
        maxSec: Math.max(seed.maxSec, 14400),
        showFilterNames: names,
        defaults,
      },
      signal
    ).catch(() => []),
    searchYoutubeDataApi(
      `${seed.title} live`,
      {
        isLiveQuery: true,
        minSec: 0,
        maxSec: 999999,
        showFilterNames: names,
        defaults,
      },
      signal
    ).catch(() => []),
  ]);
  if (regular.length + live.length > 0) {
    return dedupeMedia([...live.slice(0, 2), ...regular.slice(0, 8)]);
  }

  // Keep the keyless YouTube search fallback when the server key is unavailable.
  const [regularRaw, liveRaw] = await Promise.all([
    queryLocalYoutubeProxy(
      `${seed.title} ${seed.kind === 'movie' ? 'full movie' : 'cartoon episode'}`,
      seed.kind === 'movie' ? 'long' : 'medium',
      signal
    ),
    queryLocalYoutubeProxy(`${seed.title} live 24/7`, 'live', signal),
  ]);

  const regularItems = regularRaw
    .filter(
      (r) =>
        !r.isLive &&
        !isJunk(r.title) &&
        matchesAnyTitle(r.title, names) &&
        r.durationSec >= (seed.kind === 'movie' ? seed.minSec : 120)
    )
    .slice(0, 5)
    .map((r) => proxyItemToMediaItem(r, defaults));

  const liveItems = liveRaw
    .filter((r) => r.isLive && !isJunk(r.title) && matchesAnyTitle(r.title, names))
    .slice(0, 2)
    .map((r) => proxyItemToMediaItem(r, defaults));

  return dedupeMedia([...liveItems, ...regularItems]);
}

/**
 * Interactive YouTube search used by the Daily Programme Director menu.
 * Supports searching specifically for YouTube Live Streams (`live`), regular
 * YouTube videos (`video`), episodes, movies, or `all` (live + regular).
 */
export async function searchYoutubeCustom(
  query: string,
  mode: YoutubeSearchMode,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const apiSearch = async (
    query: string,
    isLiveQuery: boolean,
    minSec: number,
    maxSec: number,
    videoDuration?: 'any' | 'medium' | 'long'
  ) =>
    searchYoutubeDataApi(
      query,
      { isLiveQuery, minSec, maxSec, videoDuration },
      signal
    );
  try {
    if (mode === 'live') {
      const results = await apiSearch(trimmed, true, 0, 999999);
      if (results.length) return results;
    } else if (mode === 'video') {
      const results = await apiSearch(trimmed, false, 60, 21600);
      if (results.length) return results;
    } else if (mode === 'movie') {
      const results = await apiSearch(`${trimmed} full movie`, false, 2400, 14400, 'long');
      if (results.length) return results;
    } else if (mode === 'episode') {
      const results = await apiSearch(`${trimmed} full episode`, false, 180, 14400);
      if (results.length) return results;
    } else {
      const [lives, videos] = await Promise.all([
        apiSearch(trimmed, true, 0, 999999).catch(() => []),
        apiSearch(trimmed, false, 60, 21600).catch(() => []),
      ]);
      if (lives.length + videos.length) {
        return dedupeMedia([...lives.slice(0, 5), ...videos]);
      }
    }
  } catch {
    // Fall through to the keyless search fallback.
  }

  // Keyless local Vite search fallback
  if (mode === 'live') {
    const raw = await queryLocalYoutubeProxy(trimmed, 'live', signal);
    return dedupeMedia(
      raw
        .filter((r) => r.isLive && !isJunk(r.title))
        .map((r) => proxyItemToMediaItem(r))
    );
  }
  if (mode === 'video') {
    const raw = await queryLocalYoutubeProxy(trimmed, 'regular', signal);
    return dedupeMedia(
      raw
        .filter((r) => !isJunk(r.title) && (r.isLive || r.durationSec >= 45))
        .map((r) => proxyItemToMediaItem(r))
    );
  }
  if (mode === 'movie') {
    const raw = await queryLocalYoutubeProxy(
      `${trimmed} full movie`,
      'long',
      signal
    );
    return dedupeMedia(
      raw
        .filter((r) => !r.isLive && !isJunk(r.title) && r.durationSec >= 2400)
        .map((r) => proxyItemToMediaItem(r, { tmdbType: 'movie' }))
    );
  }
  if (mode === 'episode') {
    const raw = await queryLocalYoutubeProxy(
      `${trimmed} episode`,
      'medium',
      signal
    );
    return dedupeMedia(
      raw
        .filter((r) => !r.isLive && !isJunk(r.title) && r.durationSec >= 180)
        .map((r) => proxyItemToMediaItem(r))
    );
  }

  // 'all'
  const [liveRaw, videoRaw] = await Promise.all([
    queryLocalYoutubeProxy(trimmed, 'live', signal),
    queryLocalYoutubeProxy(trimmed, 'regular', signal),
  ]);
  const liveItems = liveRaw
    .filter((r) => r.isLive && !isJunk(r.title))
    .slice(0, 5)
    .map((r) => proxyItemToMediaItem(r));
  const regularItems = videoRaw
    .filter((r) => !isJunk(r.title) && (r.isLive || r.durationSec >= 45))
    .map((r) => proxyItemToMediaItem(r));
  return dedupeMedia([...liveItems, ...regularItems]);
}

export async function fetchYoutubePlaylistItems(
  playlistUrlOrId: string,
  overrideShowTitle?: string,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const playlistId = extractYoutubePlaylistId(playlistUrlOrId);
  if (!playlistId) return [];

  const params = new URLSearchParams({
    part: 'contentDetails,snippet',
    playlistId,
    maxResults: '50',
  });

  const listRes = await youtubeApiRequest('playlistItems', params, signal);
  if (!listRes.ok) return [];
  const listJson = (await listRes.json()) as {
    items?: Array<{ contentDetails?: { videoId?: string } }>;
  };

  const ids = (listJson.items ?? [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return [];

  const details = await fetchYoutubeVideoDetails(ids, signal);
  const items: MediaItem[] = [];

  for (const v of details) {
    if (v.status?.embeddable === false) continue;
    const rawTitle = v.snippet?.title ?? '';
    if (
      !rawTitle ||
      rawTitle === 'Deleted video' ||
      rawTitle === 'Private video'
    ) {
      continue;
    }
    const isLive = v.snippet?.liveBroadcastContent === 'live';
    const durationSec = isLive
      ? LIVE_SIMULCAST_BLOCK_SEC
      : parseIsoDurationSec(v.contentDetails?.duration ?? '');
    if (!isLive && durationSec < 60) continue;

    const marker = parseEpisodeMarker(rawTitle);
    const title = overrideShowTitle?.trim() || rawTitle;
    const episodeTitle = isLive
      ? `🔴 LIVE • ${rawTitle}`
      : overrideShowTitle?.trim()
      ? rawTitle
      : undefined;

    items.push({
      id: `yt:${v.id}`,
      title,
      episodeTitle,
      sourceType: 'youtube',
      src: v.id,
      durationSec,
      tmdbId: 0,
      tmdbType: !isLive && durationSec >= 3600 ? 'movie' : 'tv',
      releaseYear:
        Number.parseInt((v.snippet?.publishedAt ?? '2004').slice(0, 4), 10) ||
        2004,
      ageRating: 'TV-Y7',
      season: marker?.season,
      episode: marker?.episode,
      origin: 'youtube',
      sourceCollection: playlistId,
      isLive,
    });
  }

  return items;
}

/**
 * Keyless YouTube single-video OR live-stream import via YouTube's public oEmbed endpoint.
 */
export async function fetchYoutubeSingleVideoOembed(
  videoUrlOrId: string,
  overrideTitle?: string,
  durationSec = 1320,
  forceIsLive = false
): Promise<MediaItem | null> {
  const videoId = extractYoutubeVideoId(videoUrlOrId);
  if (!videoId) return null;

  let resolvedTitle = overrideTitle?.trim() || '';
  let channelAuthor = '';
  if (!resolvedTitle) {
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${videoId}`
        )}&format=json`
      );
      if (res.ok) {
        const json = (await res.json()) as {
          title?: string;
          author_name?: string;
        };
        resolvedTitle = json.title?.trim() || '';
        channelAuthor = json.author_name?.trim() || '';
      }
    } catch {
      // Fallback title below
    }
  }

  const isLive =
    forceIsLive ||
    isYoutubeLiveUrl(videoUrlOrId) ||
    /\b(24\/7|live stream|livestream|🔴\s*live)\b/i.test(resolvedTitle);

  const marker = parseEpisodeMarker(resolvedTitle);
  return {
    id: `yt:${videoId}`,
    title: resolvedTitle || `YouTube ${isLive ? 'Live Stream' : 'Video'} (${videoId})`,
    episodeTitle: isLive
      ? `🔴 LIVE${channelAuthor ? ` • ${channelAuthor}` : ' • YouTube Live Stream'}`
      : channelAuthor
      ? `${channelAuthor} • YouTube`
      : undefined,
    sourceType: 'youtube',
    src: videoId,
    durationSec: isLive
      ? Math.max(300, durationSec || LIVE_SIMULCAST_BLOCK_SEC)
      : Math.max(60, durationSec),
    tmdbId: 0,
    tmdbType: !isLive && durationSec >= 3600 ? 'movie' : 'tv',
    releaseYear: 2004,
    ageRating: 'TV-Y7',
    season: marker?.season,
    episode: marker?.episode,
    origin: 'youtube',
    isLive,
  };
}
