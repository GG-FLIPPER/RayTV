/**
 * Pure text helpers used by the discovery algorithm. Kept dependency-free so
 * they can be unit tested directly.
 */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'n', 's']);

export function significantTokens(s: string): string[] {
  return normalize(s)
    .split(' ')
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
}

/** True when every significant token of `needle` appears in `haystack`. */
export function containsTitle(haystack: string, needle: string): boolean {
  const hay = new Set(normalize(haystack).split(' '));
  // Also accept tokens glued together (e.g. "spongebob" vs "sponge bob", "xmen" vs "x men")
  const glued = normalize(haystack).replace(/ /g, '');
  const tokens = significantTokens(needle);
  if (tokens.length === 0) return false;
  return tokens.every((t) => hay.has(t) || glued.includes(t));
}

export function matchesAnyTitle(haystack: string, titles: string[]): boolean {
  return titles.some((t) => containsTitle(haystack, t));
}

/**
 * Things that are NOT programmes: bumpers, promos, commercials, block / tape
 * recordings, trailers, fan edits, etc.
 */
export const JUNK_PATTERN =
  /\b(bumpers?|commercials?|promos?|promotional|trailers?|teasers?|idents?|intros?|opening|outro|theme song|credits|sample|previews?|interviews?|behind the scenes|bloopers?|hentai|ytp|parody|reaction|review|fandub|abridged|full tape|recordings?|kids ?wb|woc|original airing|tv rip compilation|toonami|cartoon cartoon fridays|station id|sneak peek|gameplay|lets play|walkthrough|music video|amv|soundtrack|ost|karaoke|dub test|leaked|storyboard|pilot pitch)\b/i;

export function isJunk(text: string): boolean {
  return JUNK_PATTERN.test(text);
}

export interface EpisodeMarker {
  season: number;
  episode: number;
  /** Index where the marker starts within the input */
  index: number;
  /** Length of the matched marker */
  length: number;
}

const EPISODE_PATTERNS: RegExp[] = [
  /\bs(\d{1,4})\s*[ ._-]?\s*e(\d{1,3})\b/i, // S01E02, S1 E2, s1930e01
  /\b(\d{1,2})x(\d{1,3})\b/i, // 1x02
  /\b(\d{1,2}),(\d{1,3})\b/, // 01,02 (Powerpuff collections)
  /\bseason\s*(\d{1,2})\D{1,20}?episode\s*(\d{1,3})\b/i, // Season 1 Episode 2
];

export function parseEpisodeMarker(text: string): EpisodeMarker | null {
  for (const re of EPISODE_PATTERNS) {
    const m = re.exec(text);
    if (m) {
      return {
        season: Number.parseInt(m[1], 10),
        episode: Number.parseInt(m[2], 10),
        index: m.index,
        length: m[0].length,
      };
    }
  }
  return null;
}

/** Parse Archive.org `length` values ("1429.12" or "00:23:49"). */
export function parseLengthSec(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const s = String(value).trim();
  if (!s) return 0;
  if (s.includes(':')) {
    return s
      .split(':')
      .map((p) => Number.parseFloat(p) || 0)
      .reduce((acc, p) => acc * 60 + p, 0);
  }
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/** Parse ISO-8601 YouTube durations (PT1H2M3S). */
export function parseIsoDurationSec(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  if (!m) return 0;
  const [, d, h, mi, s] = m.map((x) => (x ? Number.parseInt(x, 10) : 0));
  return d * 86400 + h * 3600 + mi * 60 + s;
}

export function basenameWithoutExt(path: string): string {
  const base = path.split('/').pop() ?? path;
  return base.replace(/\.(ia\.)?mp4$/i, '').replace(/_512kb$/i, '');
}

/**
 * Turn a messy file name into a human episode title:
 * "Courage the Cowardly Dog - 01x02 - Cajun Granny Stew" → "Cajun Granny Stew"
 */
export function cleanEpisodeTitle(fileName: string, showTitles: string[]): string {
  let s = basenameWithoutExt(fileName)
    .replace(/[_]+/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*(?:1080p|720p|480p|x26[45]|hevc|dvd|web|hdtv|upscale|rip)[^)]*\)/gi, ' ')
    .replace(/\b(1080p|720p|480p|x26[45]|h\.?26[45]|hevc|dvdrip|webrip|web-dl|hdtv|ai upscale|remastered|restored)\b/gi, ' ');

  const marker = parseEpisodeMarker(s);
  if (marker) {
    s = s.slice(marker.index + marker.length);
  }

  // Strip show names (and aliases) wherever they appear
  for (const t of showTitles) {
    const words = significantTokens(t);
    if (words.length === 0) continue;
    const pattern = new RegExp(
      words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^a-z0-9]+(?:[a-z]+[^a-z0-9]+){0,2}?'),
      'i'
    );
    s = s.replace(pattern, ' ');
  }

  s = s
    .replace(/♪/g, '')
    .replace(/\s*[-–—|:]+\s*/g, ' – ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s–\-.,]+|[\s–\-.,]+$/g, '')
    .trim();

  // Numeric-only leftovers ("2897", "01") aren't titles
  if (!s || /^\d+$/.test(s) || s.length < 2) return '';
  return s;
}

/**
 * Text before the episode marker usually names the show
 * ("Lilo & Stitch The Series S2E19 …"). If that prefix clearly names a
 * different show, the file is rejected.
 */
export function prefixNamesOtherShow(fileName: string, showTitles: string[]): boolean {
  const base = basenameWithoutExt(fileName).replace(/_/g, ' ');
  const marker = parseEpisodeMarker(base);
  if (!marker) return false;
  const prefix = base.slice(0, marker.index);
  const prefixTokens = significantTokens(prefix).filter((t) => !/^\d+$/.test(t) && t !== 'season' && t !== 'episode' && t !== 'ep');
  if (prefixTokens.length < 2) return false;
  return !matchesAnyTitle(prefix, showTitles);
}

/** Small, fast, seedable PRNG (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Run async tasks with a concurrency limit. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
