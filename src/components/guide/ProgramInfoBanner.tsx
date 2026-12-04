import { X } from 'lucide-react';
import { formatClockTime } from '../../services/scheduleEngine';
import { useTmdbMetadata } from '../../hooks/useTmdbMetadata';
import type {
  ChannelDefinition,
  ScheduledSlot,
  UIMode,
} from '../../types/broadcast';

interface ProgramInfoBannerProps {
  open: boolean;
  channel: ChannelDefinition;
  slot: ScheduledSlot;
  uiMode: UIMode;
  tmdbRefreshNonce: number;
  onClose: () => void;
}

export function ProgramInfoBanner({
  open,
  channel,
  slot,
  uiMode,
  tmdbRefreshNonce,
  onClose,
}: ProgramInfoBannerProps) {
  const currentMeta = useTmdbMetadata(slot.program, tmdbRefreshNonce);

  if (!open || !currentMeta) return null;

  const progressPct = Math.min(
    100,
    Math.max(0, (slot.elapsedSec / Math.max(1, slot.slotDurationSec)) * 100)
  );

  const displayTitle = slot.program.title;
  const displayEpisode =
    currentMeta.episodeName && slot.program.season && slot.program.episode
      ? `S${String(slot.program.season).padStart(2, '0')}E${String(slot.program.episode).padStart(2, '0')} • ${currentMeta.episodeName}`
      : slot.program.episodeTitle;
  const displayOverview = currentMeta.episodeOverview || currentMeta.overview;

  return (
    <div
      className={`info-banner info-theme-${uiMode}`}
      role="region"
      aria-label="Current Programme Information"
    >
      <img
        src={currentMeta.posterUrl}
        alt={displayTitle}
        className="info-poster"
      />
      <div className="info-content">
        <div className="info-top-row">
          <span
            className="info-ch-pill"
            style={{ borderColor: channel.accentColor, color: channel.accentColor }}
          >
            CH {channel.number} • {channel.name}
          </span>
          <span className="info-source-pill">
            {slot.program.isLive
              ? '🔴 YouTube Live Stream'
              : slot.program.sourceType === 'youtube'
              ? 'YouTube Video'
              : 'Internet Archive MP4'}
          </span>
          <span className="info-tmdb-pill">
            Metadata: themoviedb.org (
            {currentMeta.source === 'tmdb-live' ? 'Live' : 'Cache'})
          </span>
          <button
            type="button"
            className="info-close-btn"
            onClick={onClose}
            aria-label="Close Programme Info"
          >
            <X size={16} />
          </button>
        </div>

        <h3 className="info-title">
          {displayTitle}{' '}
          <span className="info-year">
            ({slot.program.releaseYear || currentMeta.releaseYear})
          </span>
        </h3>

        {displayEpisode && <div className="info-episode">{displayEpisode}</div>}

        <div className="info-stats-row">
          <span className="info-star">★ {currentMeta.voteAverage.toFixed(1)}</span>
          <span>{slot.program.ageRating}</span>
          <span>{currentMeta.genres.join(' • ')}</span>
          <span>
            {formatClockTime(slot.slotStartMs)} –{' '}
            {formatClockTime(slot.slotEndMs)}
          </span>
        </div>

        <p className="info-overview">{displayOverview}</p>

        <div className="info-progress-wrap">
          <div className="info-progress-track">
            <div
              className="info-progress-fill"
              style={{
                width: `${progressPct}%`,
                background: channel.accentColor,
              }}
            />
          </div>
          <div className="info-next-line">
            Up Next at {formatClockTime(slot.nextSlotStartMs)}:{' '}
            <strong>{slot.nextProgram.title}</strong>
            {slot.nextProgram.episodeTitle
              ? ` — ${slot.nextProgram.episodeTitle}`
              : ''}
          </div>
        </div>
      </div>
    </div>
  );
}
