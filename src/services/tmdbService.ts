import { getFallbackMetadata } from '../data/tmdbFallback';
import type { TmdbMetadata } from '../types/broadcast';

const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p';
const CACHE_STORAGE_KEY = 'raytv_tmdb_cache_v2';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

interface CachedEntry {
  savedAt: number;
  data: TmdbMetadata;
}

const memoryCache = new Map<string, TmdbMetadata>();
const inflight = new Map<string, Promise<TmdbMetadata>>();

export function buildTmdbRequest(
  tmdbType: 'tv' | 'movie',
  tmdbId: number
): { url: string; headers: Record<string, string> } {
  const params = new URLSearchParams({
    path: `/${tmdbType}/${tmdbId}`,
    language: 'en-US',
  });
  return { url: `/api/tmdb?${params.toString()}`, headers: { Accept: 'application/json' } };
}

function readLocalCache(): Record<string, CachedEntry> {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedEntry>;
  } catch {
    return {};
  }
}

function writeLocalCache(cache: Record<string, CachedEntry>): void {
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

export function clearTmdbCache(): void {
  memoryCache.clear();
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface RawTmdbPayload {
  id?: number;
  title?: string;
  name?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genres?: Array<{ id: number; name: string }>;
  tagline?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
}

interface RawTmdbEpisodePayload {
  name?: string;
  overview?: string;
}

async function resolveTmdbIdBySearch(
  tmdbType: 'tv' | 'movie',
  title: string,
  year?: number
): Promise<number> {
  const params = new URLSearchParams({
    path: `/search/${tmdbType}`,
    query: title,
    language: 'en-US',
    include_adult: 'false',
  });
  if (year && year > 1920) {
    params.set(
      tmdbType === 'tv' ? 'first_air_date_year' : 'year',
      String(year)
    );
  }
  const res = await fetch(`/api/tmdb?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return 0;
  const json = (await res.json()) as { results?: Array<{ id: number }> };
  return json.results?.[0]?.id ?? 0;
}

export async function fetchTmdbMetadata(
  tmdbType: 'tv' | 'movie',
  tmdbId: number,
  fallbackTitle?: string,
  fallbackYear?: number,
  season?: number,
  episode?: number
): Promise<TmdbMetadata> {
  const fallback = getFallbackMetadata(
    tmdbType,
    tmdbId,
    fallbackTitle,
    fallbackYear
  );
  const epKey =
    tmdbType === 'tv' && season && episode ? `:s${season}e${episode}` : '';
  const idPart = tmdbId > 0 ? String(tmdbId) : (fallbackTitle ?? 'unknown').toLowerCase();
  const cacheKey = `${tmdbType}:${idPart}${epKey}`;

  const inMemory = memoryCache.get(cacheKey);
  if (inMemory) {
    return inMemory;
  }

  const localCache = readLocalCache();
  const cached = localCache[cacheKey];
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    memoryCache.set(cacheKey, cached.data);
    return cached.data;
  }

  const existing = inflight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<TmdbMetadata> => {
    try {
      let resolvedId = tmdbId;
      if (resolvedId <= 0 && fallbackTitle) {
        resolvedId = await resolveTmdbIdBySearch(
          tmdbType,
          fallbackTitle,
          fallbackYear
        );
      }
      if (resolvedId <= 0) {
        return fallback;
      }

      const { url, headers } = buildTmdbRequest(tmdbType, resolvedId);
      const response = await fetch(url, { headers });
      if (!response.ok) {
        return fallback;
      }
      const payload = (await response.json()) as RawTmdbPayload;
      const dateStr = payload.release_date || payload.first_air_date || '';
      const parsedYear = Number.parseInt(dateStr.slice(0, 4), 10);

      let episodeName: string | undefined;
      let episodeOverview: string | undefined;
      if (tmdbType === 'tv' && season && episode && season > 0 && episode > 0) {
        try {
          const epPath = `/tv/${resolvedId}/season/${season}/episode/${episode}`;
          const epParams = new URLSearchParams({ path: epPath, language: 'en-US' });
          const epRes = await fetch(`/api/tmdb?${epParams.toString()}`, {
            headers: { Accept: 'application/json' },
          });
          if (epRes.ok) {
            const epPayload = (await epRes.json()) as RawTmdbEpisodePayload;
            episodeName = epPayload.name || undefined;
            episodeOverview = epPayload.overview?.trim() || undefined;
          }
        } catch {
          // Episode details are optional
        }
      }

      const enriched: TmdbMetadata = {
        tmdbId: resolvedId,
        tmdbType,
        title: payload.title || payload.name || fallback.title,
        overview: payload.overview?.trim() || fallback.overview,
        releaseYear: Number.isFinite(parsedYear)
          ? parsedYear
          : fallback.releaseYear,
        voteAverage:
          typeof payload.vote_average === 'number' && payload.vote_average > 0
            ? Math.round(payload.vote_average * 10) / 10
            : fallback.voteAverage,
        genres:
          payload.genres && payload.genres.length > 0
            ? payload.genres.map((g) => g.name).slice(0, 3)
            : fallback.genres,
        tagline: payload.tagline || fallback.tagline,
        posterUrl: payload.poster_path
          ? `${TMDB_IMG_BASE}/w342${payload.poster_path}`
          : fallback.posterUrl,
        backdropUrl: payload.backdrop_path
          ? `${TMDB_IMG_BASE}/w780${payload.backdrop_path}`
          : fallback.backdropUrl,
        episodeName,
        episodeOverview,
        source: 'tmdb-live',
      };

      memoryCache.set(cacheKey, enriched);
      const latestCache = readLocalCache();
      latestCache[cacheKey] = { savedAt: Date.now(), data: enriched };
      writeLocalCache(latestCache);
      return enriched;
    } catch {
      return fallback;
    } finally {
      inflight.delete(cacheKey);
    }
  })();

  inflight.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function testTmdbConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const { url, headers } = buildTmdbRequest('tv', 387);
    const res = await fetch(url, { headers });
    if (res.ok) {
      clearTmdbCache();
      return { ok: true, message: 'Connected to TMDB Live API!' };
    }
    return {
      ok: false,
      message: `TMDB returned HTTP ${res.status}. Verify your v3 key or v4 Read Access Token.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Network error reaching themoviedb.org. Using fallback cache.',
    };
  }
}
