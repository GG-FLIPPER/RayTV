import { useEffect, useState } from 'react';
import { getFallbackMetadata } from '../data/tmdbFallback';
import { fetchTmdbMetadata } from '../services/tmdbService';
import type { MediaItem, TmdbMetadata } from '../types/broadcast';

export function useTmdbMetadata(
  item: MediaItem | null | undefined,
  refreshNonce = 0
): TmdbMetadata | null {
  const [metadata, setMetadata] = useState<TmdbMetadata | null>(() =>
    item
      ? getFallbackMetadata(
          item.tmdbType,
          item.tmdbId,
          item.title,
          item.releaseYear
        )
      : null
  );

  useEffect(() => {
    if (!item) {
      setMetadata(null);
      return;
    }

    let cancelled = false;
    setMetadata(
      getFallbackMetadata(
        item.tmdbType,
        item.tmdbId,
        item.title,
        item.releaseYear
      )
    );

    void fetchTmdbMetadata(
      item.tmdbType,
      item.tmdbId,
      item.title,
      item.releaseYear,
      item.season,
      item.episode
    ).then((result) => {
      if (!cancelled) {
        setMetadata(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    item?.id,
    item?.tmdbId,
    item?.tmdbType,
    item?.title,
    item?.releaseYear,
    item?.season,
    item?.episode,
    refreshNonce,
  ]);

  return metadata;
}
