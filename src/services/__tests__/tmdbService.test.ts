import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTmdbRequest,
  clearTmdbCache,
  fetchTmdbMetadata,
} from '../tmdbService';

describe('tmdbService', () => {
  beforeEach(() => {
    clearTmdbCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('routes metadata requests through the server without exposing credentials', () => {
    const request = buildTmdbRequest('movie', 10378);
    expect(request.url).toContain('/api/tmdb?');
    expect(request.url).toContain('path=%2Fmovie%2F10378');
    expect(request.url).not.toContain('api_key=');
    expect(request.headers.Authorization).toBeUndefined();
  });

  it('returns bundled fallback metadata cleanly when no API key is configured', async () => {
    const meta = await fetchTmdbMetadata('movie', 13377, '');
    expect(meta.source).toBe('fallback');
    expect(meta.title).toBe('How the Grinch Stole Christmas!');
    expect(meta.releaseYear).toBe(1966);
    expect(meta.posterUrl).toContain('data:image/svg+xml');
  });

  it('hydrates live TMDB metadata and image URLs when fetch succeeds', async () => {
    const mockFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'Big Buck Bunny',
        overview: 'Live TMDB overview text.',
        release_date: '2008-04-10',
        vote_average: 6.64,
        genres: [{ id: 16, name: 'Animation' }, { id: 35, name: 'Comedy' }],
        poster_path: '/bbb-poster.jpg',
        backdrop_path: '/bbb-backdrop.jpg',
      }),
    } as Response);

    const meta = await fetchTmdbMetadata('movie', 10378, 'Big Buck Bunny');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(meta.source).toBe('tmdb-live');
    expect(meta.overview).toBe('Live TMDB overview text.');
    expect(meta.posterUrl).toBe('https://image.tmdb.org/t/p/w342/bbb-poster.jpg');
    expect(meta.backdropUrl).toBe('https://image.tmdb.org/t/p/w780/bbb-backdrop.jpg');
    expect(meta.voteAverage).toBe(6.6);
  });

  it('falls back gracefully to bundled metadata when network fetch rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));

    const meta = await fetchTmdbMetadata('tv', 8285, 'Courage the Cowardly Dog');
    expect(meta.source).toBe('fallback');
    expect(meta.title).toBe('Courage the Cowardly Dog');
  });
});
