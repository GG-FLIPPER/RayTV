import { formatClockTime } from '../../services/scheduleEngine';
import { useTmdbMetadata } from '../../hooks/useTmdbMetadata';
import type { ChannelDefinition, MediaItem } from '../../types/broadcast';

interface UpNextOverlayProps {
  channel: ChannelDefinition;
  nextProgram: MediaItem;
  nextSlotStartMs: number;
  visible: boolean;
  tmdbRefreshNonce: number;
}

const KICKER_BY_CHANNEL: Record<ChannelDefinition['id'], string> = {
  'ray-prime': '☀ COMING UP NEXT ON RAYTV',
  'ray-toons': 'UP NEXT! DON’T TOUCH THAT DIAL!',
  'solar-plex': 'NEXT FEATURE PRESENTATION',
  'ray-action': 'INCOMING TRANSMISSION // UP NEXT',
  'ray-holiday': '❄ UP NEXT ON RAYTV HOLIDAY ❄',
};

export function UpNextOverlay({
  channel,
  nextProgram,
  nextSlotStartMs,
  visible,
  tmdbRefreshNonce,
}: UpNextOverlayProps) {
  const metadata = useTmdbMetadata(nextProgram, tmdbRefreshNonce);

  if (!visible || !metadata) return null;

  const startLabel = formatClockTime(nextSlotStartMs);
  const displayTitle = nextProgram.title;
  const episodeSub =
    metadata.episodeName && nextProgram.season && nextProgram.episode
      ? `S${String(nextProgram.season).padStart(2, '0')}E${String(nextProgram.episode).padStart(2, '0')} • ${metadata.episodeName}`
      : nextProgram.episodeTitle;

  return (
    <aside
      className={`upnext-overlay upnext-${channel.id}`}
      aria-label={`Up next on ${channel.name}: ${displayTitle} at ${startLabel}`}
    >
      <div className="upnext-poster-wrap">
        <img
          src={metadata.posterUrl}
          alt={displayTitle}
          className="upnext-poster"
        />
      </div>
      <div className="upnext-body">
        <div className="upnext-kicker">{KICKER_BY_CHANNEL[channel.id]}</div>
        <div className="upnext-title">{displayTitle}</div>
        {episodeSub && <div className="upnext-episode">{episodeSub}</div>}
        <div className="upnext-meta">
          <span className="upnext-time">AT {startLabel}</span>
          <span>•</span>
          <span>{nextProgram.releaseYear || metadata.releaseYear}</span>
          <span>•</span>
          <span className="upnext-rating">★ {metadata.voteAverage.toFixed(1)}</span>
          <span className="upnext-badge">{nextProgram.ageRating}</span>
        </div>
      </div>
    </aside>
  );
}
