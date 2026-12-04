import { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import {
  formatClockTime,
  formatDuration,
  getChannelEPG,
} from '../../services/scheduleEngine';
import { useTmdbMetadata } from '../../hooks/useTmdbMetadata';
import type {
  ChannelDefinition,
  ChannelId,
  EpgSlotEntry,
  MediaItem,
  UIMode,
} from '../../types/broadcast';

interface EpgModalProps {
  open: boolean;
  channels: ChannelDefinition[];
  activeChannelId: ChannelId;
  nowMs: number;
  uiMode: UIMode;
  tmdbRefreshNonce: number;
  playlistsByChannel: Record<ChannelId, MediaItem[]>;
  offsetsByChannel: Record<ChannelId, number>;
  onSelectChannel: (id: ChannelId) => void;
  onOpenProgrammeEditor: () => void;
  onClose: () => void;
}

const WINDOW_HOURS = 3;
const WINDOW_BEFORE_MS = 30 * 60 * 1000;
const TOTAL_WINDOW_MS = WINDOW_BEFORE_MS + WINDOW_HOURS * 60 * 60 * 1000;

export function EpgModal({
  open,
  channels,
  activeChannelId,
  nowMs,
  uiMode,
  tmdbRefreshNonce,
  playlistsByChannel,
  offsetsByChannel,
  onSelectChannel,
  onOpenProgrammeEditor,
  onClose,
}: EpgModalProps) {
  const [selectedEntry, setSelectedEntry] = useState<EpgSlotEntry | null>(null);

  const windowStartMs = nowMs - WINDOW_BEFORE_MS;
  const windowEndMs = windowStartMs + TOTAL_WINDOW_MS;

  const rows = useMemo(() => {
    return channels.map((ch) => ({
      channel: ch,
      entries: getChannelEPG(
        ch,
        nowMs,
        WINDOW_HOURS,
        playlistsByChannel[ch.id],
        offsetsByChannel[ch.id] ?? 0
      ),
    }));
  }, [channels, Math.floor(nowMs / 30000), playlistsByChannel, offsetsByChannel]);

  const defaultEntry = useMemo(() => {
    const activeRow = rows.find((r) => r.channel.id === activeChannelId);
    return (
      activeRow?.entries.find((e) => e.isCurrent) ??
      rows[0]?.entries[0] ??
      null
    );
  }, [rows, activeChannelId]);

  const focusedEntry = selectedEntry ?? defaultEntry;
  const focusedMeta = useTmdbMetadata(
    focusedEntry?.program,
    tmdbRefreshNonce
  );

  if (!open) return null;

  const timeTicks: number[] = [];
  const firstHalfHour =
    Math.ceil(windowStartMs / (30 * 60 * 1000)) * (30 * 60 * 1000);
  for (let t = firstHalfHour; t < windowEndMs; t += 30 * 60 * 1000) {
    timeTicks.push(t);
  }

  const nowNeedlePct = ((nowMs - windowStartMs) / TOTAL_WINDOW_MS) * 100;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="RayTV Interactive TV Guide"
      onClick={onClose}
    >
      <div
        className={`epg-modal epg-theme-${uiMode}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="epg-header">
          <div className="epg-header-title">
            <span className="epg-sun-mark">☀</span>
            <div>
              <h2>RAYTV PROGRAM GUIDE</h2>
              <p>
                Live Wall-Clock Schedule • {formatClockTime(nowMs)} • Click any
                channel to tune
              </p>
            </div>
          </div>
          <div className="epg-header-actions">
            <button
              type="button"
              className="prog-btn prog-btn-primary"
              onClick={() => {
                onClose();
                onOpenProgrammeEditor();
              }}
            >
              <SlidersHorizontal size={14} />
              <span>Edit Daily Programme</span>
            </button>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close TV Guide"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Focused Programme TMDB Preview Pane */}
        {focusedEntry && focusedMeta && (
          <div className="epg-preview-pane">
            <img
              src={focusedMeta.posterUrl}
              alt={focusedEntry.program.title}
              className="epg-preview-poster"
            />
            <div className="epg-preview-info">
              <div className="epg-preview-topline">
                <h3>{focusedEntry.program.title}</h3>
                <span className="epg-rating-pill">
                  ★ {focusedMeta.voteAverage.toFixed(1)}
                </span>
                <span className="epg-year-pill">
                  {focusedEntry.program.releaseYear || focusedMeta.releaseYear}
                </span>
                <span className="epg-age-pill">
                  {focusedEntry.program.ageRating}
                </span>
                {focusedEntry.program.isLive && (
                  <span className="prog-badge-live">🔴 YT LIVE</span>
                )}
                <span className="epg-tmdb-badge">
                  {focusedMeta.source === 'tmdb-live'
                    ? 'TMDB Live'
                    : 'TMDB Cache'}
                </span>
              </div>
              <div className="epg-preview-sub">
                {focusedMeta.episodeName &&
                focusedEntry.program.season &&
                focusedEntry.program.episode
                  ? `S${String(focusedEntry.program.season).padStart(2, '0')}E${String(focusedEntry.program.episode).padStart(2, '0')} • ${focusedMeta.episodeName} • `
                  : focusedEntry.program.episodeTitle
                  ? `${focusedEntry.program.episodeTitle} • `
                  : ''}
                {formatClockTime(focusedEntry.slotStartMs)} –{' '}
                {formatClockTime(focusedEntry.slotEndMs)} (
                {formatDuration(focusedEntry.program.durationSec)}) •{' '}
                {focusedMeta.genres.join(', ')}
              </div>
              <p className="epg-preview-overview">
                {focusedMeta.episodeOverview || focusedMeta.overview}
              </p>
            </div>
          </div>
        )}

        {/* Horizontal EPG Grid */}
        <div className="epg-grid-scroll">
          <div className="epg-timeline-header">
            <div className="epg-channel-col-head">CHANNEL</div>
            <div className="epg-track-head">
              {timeTicks.map((t) => {
                const leftPct = ((t - windowStartMs) / TOTAL_WINDOW_MS) * 100;
                return (
                  <span
                    key={t}
                    className="epg-time-tick"
                    style={{ left: `${leftPct}%` }}
                  >
                    {formatClockTime(t)}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="epg-rows-wrap">
            <div
              className="epg-now-needle"
              style={{
                left: `calc(168px + (100% - 168px) * ${nowNeedlePct / 100})`,
              }}
              aria-hidden="true"
            />

            {rows.map(({ channel, entries }) => (
              <div
                key={channel.id}
                className={`epg-row ${
                  channel.id === activeChannelId ? 'is-active-channel' : ''
                }`}
              >
                <button
                  type="button"
                  className="epg-channel-cell"
                  onClick={() => {
                    onSelectChannel(channel.id);
                    onClose();
                  }}
                >
                  <span
                    className="epg-ch-num"
                    style={{ color: channel.accentColor }}
                  >
                    {channel.number}
                  </span>
                  <span className="epg-ch-name">{channel.name}</span>
                </button>

                <div className="epg-slots-track">
                  {entries.map((entry, idx) => {
                    const clampedStart = Math.max(
                      windowStartMs,
                      entry.slotStartMs
                    );
                    const clampedEnd = Math.min(windowEndMs, entry.slotEndMs);
                    const leftPct =
                      ((clampedStart - windowStartMs) / TOTAL_WINDOW_MS) * 100;
                    const widthPct = Math.max(
                      2.5,
                      ((clampedEnd - clampedStart) / TOTAL_WINDOW_MS) * 100
                    );
                    const isSelected =
                      focusedEntry?.channelId === entry.channelId &&
                      focusedEntry?.slotStartMs === entry.slotStartMs;

                    return (
                      <button
                        key={`${entry.channelId}-${entry.slotStartMs}-${idx}`}
                        type="button"
                        className={`epg-slot-block ${
                          entry.isCurrent ? 'is-live-slot' : ''
                        } ${isSelected ? 'is-selected-slot' : ''}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                        onMouseEnter={() => setSelectedEntry(entry)}
                        onFocus={() => setSelectedEntry(entry)}
                        onClick={() => {
                          setSelectedEntry(entry);
                          onSelectChannel(channel.id);
                          onClose();
                        }}
                      >
                        <span className="epg-slot-title">
                          {entry.program.title}
                        </span>
                        <span className="epg-slot-time">
                          {entry.program.episodeTitle
                            ? `${formatClockTime(entry.slotStartMs)} • ${entry.program.episodeTitle}`
                            : formatClockTime(entry.slotStartMs)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
