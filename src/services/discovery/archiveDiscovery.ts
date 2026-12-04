import type { ShowSeed } from '../../data/showLineup';
import type { MediaItem } from '../../types/broadcast';
import {
  basenameWithoutExt,
  cleanEpisodeTitle,
  isJunk,
  mapWithConcurrency,
  matchesAnyTitle,
  normalize,
  parseEpisodeMarker,
  parseLengthSec,
  prefixNamesOtherShow,
} from './text';

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';
const ARCHIVE_METADATA_BASE = 'https://archive.org/metadata';
const HEVC_PATTERN = /\b(x265|h\.?265|hevc|10bit)\b/i;

interface ArchiveDoc {
  identifier: string;
  title?: string | string[];
  downloads?: number;
}

interface ArchiveFile {
  name?: string;
  length?: string | number;
  private?: string | boolean;
  format?: string;
}

interface ArchiveMetadataResponse {
  is_dark?: boolean;
  metadata?: {
    title?: string | string[];
    year?: string | number;
    'access-restricted-item'?: string | boolean;
  };
  files?: ArchiveFile[];
}

export function buildArchiveDownloadUrl(
  identifier: string,
  filePath: string
): string {
  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
}

function asSingleString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

function formatEpisodeLabel(
  season: number | undefined,
  episode: number | undefined,
  cleanTitle: string
): string | undefined {
  const code =
    season !== undefined && episode !== undefined
      ? `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`
      : '';
  if (code && cleanTitle) return `${code} • ${cleanTitle}`;
  if (code) return code;
  if (cleanTitle) return cleanTitle;
  return undefined;
}

function scoreArchiveFile(fileName: string, hasEpisodeMarker: boolean): number {
  let score = 0;
  const lower = fileName.toLowerCase();
  // Archive.org browser-transcoded H.264/AAC derivatives play reliably everywhere
  if (lower.endsWith('.ia.mp4')) score += 45;
  else if (lower.endsWith('.mp4')) score += 20;
  if (hasEpisodeMarker) score += 25;
  if (lower.includes('_512kb.mp4')) score -= 10;
  if (HEVC_PATTERN.test(fileName)) score -= 80;
  return score;
}

export interface RankedArchiveCandidate {
  item: MediaItem;
  score: number;
  dedupKey: string;
}

export function extractArchiveEpisodesFromMetadata(
  identifier: string,
  meta: ArchiveMetadataResponse,
  seed: ShowSeed
): RankedArchiveCandidate[] {
  if (
    meta.is_dark ||
    meta.metadata?.['access-restricted-item'] === 'true' ||
    meta.metadata?.['access-restricted-item'] === true
  ) {
    return [];
  }

  const showTitles = [seed.title, ...(seed.aliases ?? [])];
  const files = meta.files ?? [];

  // Sort so .ia.mp4 H.264 derivatives are evaluated ahead of raw uploads
  const mp4Files = files
    .filter((f) => {
      const name = f.name ?? '';
      if (!name.toLowerCase().endsWith('.mp4')) return false;
      if (f.private === 'true' || f.private === true) return false;
      if (/video_ts|sample/i.test(name)) return false;
      return true;
    })
    .sort((a, b) => {
      const aIa = (a.name ?? '').toLowerCase().endsWith('.ia.mp4') ? 0 : 1;
      const bIa = (b.name ?? '').toLowerCase().endsWith('.ia.mp4') ? 0 : 1;
      return aIa - bIa;
    });

  // Track which basenames have a non-HEVC playable variant
  const hasNonHevcBase = new Set<string>();
  for (const f of mp4Files) {
    const name = f.name ?? '';
    if (!HEVC_PATTERN.test(name)) {
      hasNonHevcBase.add(normalize(basenameWithoutExt(name)));
    }
  }

  const perFileBaseSeen = new Set<string>();
  const candidates: RankedArchiveCandidate[] = [];

  for (const f of mp4Files) {
    const name = f.name ?? '';
    const baseKey = normalize(basenameWithoutExt(name));
    if (!baseKey || perFileBaseSeen.has(baseKey)) continue;

    // Skip HEVC / x265 files completely (poor browser <video> support)
    if (HEVC_PATTERN.test(name)) continue;

    const lengthSec = Math.round(parseLengthSec(f.length));
    if (lengthSec < seed.minSec || lengthSec > seed.maxSec) continue;

    if (isJunk(name)) continue;
    if (seed.kind === 'series' && prefixNamesOtherShow(name, showTitles)) {
      continue;
    }

    perFileBaseSeen.add(baseKey);

    const marker = parseEpisodeMarker(name);
    const cleanTitle = cleanEpisodeTitle(name, showTitles);
    const season = marker?.season;
    const episode = marker?.episode;
    const episodeTitle =
      seed.kind === 'movie'
        ? `${seed.year} Feature Film`
        : formatEpisodeLabel(season, episode, cleanTitle);

    const dedupKey =
      seed.kind === 'movie'
        ? normalize(seed.title)
        : season !== undefined && episode !== undefined
        ? `${normalize(seed.title)}::s${season}e${episode}`
        : cleanTitle
        ? `${normalize(seed.title)}::${normalize(cleanTitle)}`
        : `${normalize(seed.title)}::${identifier}::${baseKey}`;

    const score = scoreArchiveFile(name, Boolean(marker));

    const item: MediaItem = {
      id: `ia:${identifier}:${baseKey.slice(0, 48)}`,
      title: seed.title,
      episodeTitle,
      sourceType: 'archive',
      src: buildArchiveDownloadUrl(identifier, name),
      durationSec: lengthSec,
      tmdbId: seed.tmdbId,
      tmdbType: seed.tmdbType,
      releaseYear: seed.year,
      ageRating: seed.ageRating,
      season,
      episode,
      origin: 'archive',
      sourceCollection: identifier,
    };

    candidates.push({ item, score, dedupKey });
  }

  return candidates;
}

export async function discoverArchiveForSeed(
  seed: ShowSeed,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const names = [seed.title, ...(seed.aliases ?? [])];
  const titleClauses = names
    .map((n) => `title:("${n.replace(/"/g, '')}")`)
    .join(' OR ');
  const query = `(${titleClauses}) AND mediatype:(movies)`;

  const params = new URLSearchParams();
  params.set('q', query);
  params.append('fl[]', 'identifier');
  params.append('fl[]', 'title');
  params.append('fl[]', 'downloads');
  params.append('sort[]', 'downloads desc');
  params.set('rows', '10');
  params.set('page', '1');
  params.set('output', 'json');

  const searchRes = await fetch(`${ARCHIVE_SEARCH_URL}?${params.toString()}`, {
    signal,
  });
  if (!searchRes.ok) return [];
  const searchJson = (await searchRes.json()) as {
    response?: { docs?: ArchiveDoc[] };
  };
  const docs = searchJson.response?.docs ?? [];

  const filteredDocs = docs
    .filter((doc) => {
      const title = asSingleString(doc.title);
      if (!title) return false;
      if (isJunk(title)) return false;
      return matchesAnyTitle(title, names);
    })
    .slice(0, seed.kind === 'movie' ? 5 : 4);

  if (filteredDocs.length === 0) return [];

  const allCandidates = await mapWithConcurrency(
    filteredDocs,
    4,
    async (doc) => {
      try {
        const res = await fetch(
          `${ARCHIVE_METADATA_BASE}/${encodeURIComponent(doc.identifier)}`,
          { signal }
        );
        if (!res.ok) return [];
        const meta = (await res.json()) as ArchiveMetadataResponse;
        return extractArchiveEpisodesFromMetadata(doc.identifier, meta, seed);
      } catch {
        return [];
      }
    }
  );

  // Deduplicate keeping highest-scoring playable file per episode/movie
  const bestByKey = new Map<string, RankedArchiveCandidate>();
  for (const batch of allCandidates) {
    for (const candidate of batch) {
      const existing = bestByKey.get(candidate.dedupKey);
      if (!existing || candidate.score > existing.score) {
        bestByKey.set(candidate.dedupKey, candidate);
      }
    }
  }

  const limit = seed.maxEpisodes ?? (seed.kind === 'movie' ? 1 : 60);
  const items = Array.from(bestByKey.values())
    .sort((a, b) => {
      const sa = a.item.season ?? 999;
      const sb = b.item.season ?? 999;
      if (sa !== sb) return sa - sb;
      const ea = a.item.episode ?? 999;
      const eb = b.item.episode ?? 999;
      if (ea !== eb) return ea - eb;
      return b.score - a.score;
    })
    .slice(0, limit)
    .map((c) => c.item);

  return items;
}

/**
 * Interactive Archive.org search used by the Daily Programme Director menu so
 * users can search for any cartoon or movie and add episodes directly.
 */
export async function searchArchiveCustom(
  query: string,
  kind: 'series' | 'movie',
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const seed: ShowSeed = {
    title: trimmed,
    kind,
    year: 2002,
    tmdbId: 0,
    tmdbType: kind === 'movie' ? 'movie' : 'tv',
    minSec: kind === 'movie' ? 2700 : 240,
    maxSec: kind === 'movie' ? 10800 : 3600,
    ageRating: 'TV-Y7',
    maxEpisodes: kind === 'movie' ? 8 : 30,
  };

  return discoverArchiveForSeed(seed, signal);
}

/**
 * Parse a pasted Archive.org `/details/<identifier>` URL, direct `.mp4` URL,
 * or bare identifier and return playable MediaItems.
 */
export async function fetchSingleArchiveItem(
  input: string,
  overrideTitle?: string
): Promise<MediaItem[]> {
  const trimmed = input.trim();
  if (!trimmed) return [];

  // Direct MP4 URL
  if (/^https?:\/\/.+\.mp4(\?.*)?$/i.test(trimmed)) {
    const fallbackName = basenameWithoutExt(decodeURIComponent(trimmed));
    return [
      {
        id: `custom:mp4:${Date.now()}`,
        title: overrideTitle?.trim() || fallbackName || 'Custom Archive Video',
        sourceType: 'archive',
        src: trimmed,
        durationSec: 1320,
        tmdbId: 0,
        tmdbType: 'tv',
        releaseYear: 2002,
        ageRating: 'TV-Y7',
        origin: 'archive',
      },
    ];
  }

  // Extract Archive.org identifier from /details/<id> or /download/<id>/...
  const match =
    /archive\.org\/(?:details|download|embed)\/([^/?#]+)/i.exec(trimmed);
  const identifier = match ? match[1] : trimmed;

  const res = await fetch(
    `${ARCHIVE_METADATA_BASE}/${encodeURIComponent(identifier)}`
  );
  if (!res.ok) return [];
  const meta = (await res.json()) as ArchiveMetadataResponse;

  const itemTitle =
    overrideTitle?.trim() || asSingleString(meta.metadata?.title) || identifier;
  const parsedYear = Number.parseInt(String(meta.metadata?.year ?? ''), 10);

  const seed: ShowSeed = {
    title: itemTitle,
    kind: 'series',
    year: Number.isFinite(parsedYear) ? parsedYear : 2002,
    tmdbId: 0,
    tmdbType: 'tv',
    minSec: 120,
    maxSec: 10800,
    ageRating: 'TV-Y7',
    maxEpisodes: 40,
  };

  const candidates = extractArchiveEpisodesFromMetadata(identifier, meta, seed);
  return candidates.slice(0, 40).map((c) => c.item);
}
