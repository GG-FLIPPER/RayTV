import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Link2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { MEDIA_CATALOG } from '../../data/mediaCatalog';
import type { ShowSeed } from '../../data/showLineup';
import {
  fetchSingleArchiveItem,
  searchArchiveCustom,
} from '../../services/discovery/archiveDiscovery';
import {
  getChannelSeeds,
  type DiscoveryProgress,
  type DiscoverySnapshot,
} from '../../services/discovery/dailyProgrammer';
import { normalize } from '../../services/discovery/text';
import {
  extractYoutubePlaylistId,
  extractYoutubeVideoId,
  fetchYoutubePlaylistItems,
  fetchYoutubeSingleVideoOembed,
  isYoutubeLiveUrl,
  searchYoutubeCustom,
} from '../../services/discovery/youtubeDiscovery';
import {
  formatClockTime,
  formatDuration,
  getDailySchedulePreview,
} from '../../services/scheduleEngine';
import type {
  ChannelProgrammeConfig,
  ProgrammeConfigMap,
} from '../../services/programmeStore';
import type {
  ChannelDefinition,
  ChannelId,
  MediaItem,
  UIMode,
} from '../../types/broadcast';

interface ProgrammeEditorModalProps {
  open: boolean;
  channels: ChannelDefinition[];
  activeChannelId: ChannelId;
  nowMs: number;
  uiMode: UIMode;
  configs: ProgrammeConfigMap;
  playlistsByChannel: Record<ChannelId, MediaItem[]>;
  discoverySnapshot: DiscoverySnapshot;
  isDiscovering: boolean;
  discoveryProgress: DiscoveryProgress | null;
  onAirSlotNow: (channelId: ChannelId, slotIndex: number) => void;
  onMoveSlot: (channelId: ChannelId, slotIndex: number, dir: -1 | 1) => void;
  onRemoveSlot: (channelId: ChannelId, slotIndex: number) => void;
  onAddItemsToChannel: (
    channelId: ChannelId,
    items: MediaItem[],
    position: 'next' | 'end'
  ) => void;
  onToggleShowSeed: (channelId: ChannelId, showTitle: string) => void;
  onAddExtraShowSeed: (
    channelId: ChannelId,
    seed: ShowSeed,
    discoveredItems: MediaItem[]
  ) => void;
  onRemoveExtraShowSeed: (channelId: ChannelId, showTitle: string) => void;
  onShuffleChannel: (channelId: ChannelId) => void;
  onResetChannelToAuto: (channelId: ChannelId) => void;
  onRescanSources: () => void;
  onClose: () => void;
}

type EditorTab = 'lineup' | 'discover' | 'shows';
type LiveSearchMode = 'all' | 'yt-live' | 'yt-video' | 'series' | 'movie';
type SourceFilter = 'ALL' | 'YT_LIVE' | 'YT_VIDEO' | 'ARCHIVE';

function renderSourceBadge(item: MediaItem) {
  if (item.isLive) {
    return <span className="prog-origin-live">🔴 YT LIVE</span>;
  }
  if (item.sourceType === 'youtube') {
    return <span className="prog-origin-yt">▶ YouTube</span>;
  }
  return <span className="prog-origin-tag">Archive.org</span>;
}

export function ProgrammeEditorModal({
  open,
  channels,
  activeChannelId,
  nowMs,
  uiMode,
  configs,
  playlistsByChannel,
  discoverySnapshot,
  isDiscovering,
  discoveryProgress,
  onAirSlotNow,
  onMoveSlot,
  onRemoveSlot,
  onAddItemsToChannel,
  onToggleShowSeed,
  onAddExtraShowSeed,
  onRemoveExtraShowSeed,
  onShuffleChannel,
  onResetChannelToAuto,
  onRescanSources,
  onClose,
}: ProgrammeEditorModalProps) {
  const [selectedChannelId, setSelectedChannelId] =
    useState<ChannelId>(activeChannelId);
  const [tab, setTab] = useState<EditorTab>('lineup');

  // Tab 2: Library filter + live Archive/YouTube search
  const [libraryFilter, setLibraryFilter] = useState('');
  const [libraryShowFilter, setLibraryShowFilter] = useState('ALL');
  const [librarySourceFilter, setLibrarySourceFilter] =
    useState<SourceFilter>('ALL');
  const [liveQuery, setLiveQuery] = useState('');
  const [liveMode, setLiveMode] = useState<LiveSearchMode>('all');
  const [liveSearching, setLiveSearching] = useState(false);
  const [liveResults, setLiveResults] = useState<MediaItem[]>([]);
  const [liveStatus, setLiveStatus] = useState('');

  // Tab 3: Direct URL / playlist importer
  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customDurationMin, setCustomDurationMin] = useState('30');
  const [customIsLive, setCustomIsLive] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [importMessage, setImportMessage] = useState('');

  const editingChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? channels[0],
    [channels, selectedChannelId]
  );

  const channelConfig: ChannelProgrammeConfig = configs[editingChannel.id];
  const activePlaylist = playlistsByChannel[editingChannel.id] ?? [];

  const previewRows = useMemo(
    () =>
      getDailySchedulePreview(
        editingChannel,
        nowMs,
        activePlaylist,
        channelConfig.manualOffsetSec
      ),
    [editingChannel, nowMs, activePlaylist, channelConfig.manualOffsetSec]
  );

  const totalLoopDurationSec = useMemo(
    () => activePlaylist.reduce((acc, item) => acc + item.durationSec + 10, 0),
    [activePlaylist]
  );

  const allDiscoveredItems = useMemo(() => {
    const out: MediaItem[] = [];
    const seen = new Set<string>();
    const add = (item: MediaItem) => {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    };
    // Include verified built-in YouTube lives, YouTube videos & Archive items first
    for (const item of MEDIA_CATALOG) add(item);
    for (const list of Object.values(discoverySnapshot.byShow)) {
      for (const item of list) add(item);
    }
    for (const list of Object.values(discoverySnapshot.playlistByChannel)) {
      for (const item of list ?? []) add(item);
    }
    return out;
  }, [discoverySnapshot]);

  const discoveredShowNames = useMemo(() => {
    const names = new Set<string>();
    for (const item of allDiscoveredItems) {
      names.add(item.title);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allDiscoveredItems]);

  const filteredLibrary = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    return allDiscoveredItems
      .filter((item) => {
        if (libraryShowFilter !== 'ALL' && item.title !== libraryShowFilter) {
          return false;
        }
        if (librarySourceFilter === 'YT_LIVE' && !item.isLive) return false;
        if (
          librarySourceFilter === 'YT_VIDEO' &&
          (item.sourceType !== 'youtube' || item.isLive)
        ) {
          return false;
        }
        if (
          librarySourceFilter === 'ARCHIVE' &&
          item.sourceType !== 'archive'
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.episodeTitle ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 90);
  }, [allDiscoveredItems, libraryFilter, libraryShowFilter, librarySourceFilter]);

  if (!open) return null;

  const channelSeeds = getChannelSeeds(editingChannel.id, channelConfig);
  const disabledSet = new Set(channelConfig.disabledShows.map(normalize));
  const extraShowKeys = new Set(
    channelConfig.extraShows.map((s) => normalize(s.title))
  );

  const handleLiveSearch = async () => {
    const trimmed = liveQuery.trim();
    if (!trimmed) return;
    setLiveSearching(true);
    setLiveStatus(`Searching for "${trimmed}"...`);
    try {
      let combined: MediaItem[] = [];
      if (liveMode === 'yt-live') {
        combined = await searchYoutubeCustom(trimmed, 'live');
      } else if (liveMode === 'yt-video') {
        combined = await searchYoutubeCustom(trimmed, 'video');
      } else if (liveMode === 'series') {
        const [ia, yt] = await Promise.all([
          searchArchiveCustom(trimmed, 'series').catch(() => []),
          searchYoutubeCustom(trimmed, 'episode').catch(() => []),
        ]);
        combined = [...ia, ...yt];
      } else if (liveMode === 'movie') {
        const [ia, yt] = await Promise.all([
          searchArchiveCustom(trimmed, 'movie').catch(() => []),
          searchYoutubeCustom(trimmed, 'movie').catch(() => []),
        ]);
        combined = [...ia, ...yt];
      } else {
        // 'all': combine YouTube Live + Regular YouTube Videos + Archive.org!
        const [ytAll, iaAll] = await Promise.all([
          searchYoutubeCustom(trimmed, 'all').catch(() => []),
          searchArchiveCustom(trimmed, 'series').catch(() => []),
        ]);
        combined = [...ytAll, ...iaAll];
      }

      setLiveResults(combined);
      setLiveStatus(
        combined.length > 0
          ? `Found ${combined.length} playable result(s) across ${
              liveMode === 'yt-live'
                ? 'YouTube Live'
                : liveMode === 'yt-video'
                ? 'YouTube Videos'
                : 'YouTube & Archive.org'
            }!`
          : `No playable matches found for "${trimmed}". Try a shorter title or paste a direct URL in the Show Roster tab.`
      );
    } finally {
      setLiveSearching(false);
    }
  };

  const handleTrackSearchSeries = () => {
    const trimmed = liveQuery.trim();
    if (!trimmed || liveResults.length === 0) return;
    const isMovie = liveMode === 'movie';
    const newSeed: ShowSeed = {
      title: trimmed,
      kind: isMovie ? 'movie' : 'series',
      year: liveResults[0]?.releaseYear ?? 2002,
      tmdbId: 0,
      tmdbType: isMovie ? 'movie' : 'tv',
      minSec: isMovie ? 2700 : 120,
      maxSec: isMovie ? 10800 : 7200,
      ageRating: 'TV-Y7',
      maxEpisodes: 40,
    };
    onAddExtraShowSeed(editingChannel.id, newSeed, liveResults);
    setLiveStatus(
      `Added "${trimmed}" (${liveResults.length} items) to CH ${editingChannel.number} ${editingChannel.name}!`
    );
  };

  const handleImportUrl = async () => {
    const raw = customUrl.trim();
    if (!raw) return;
    setImportingUrl(true);
    setImportMessage('');

    try {
      const playlistId = extractYoutubePlaylistId(raw);
      const videoId = extractYoutubeVideoId(raw);

      if (playlistId && !videoId) {
        const items = await fetchYoutubePlaylistItems(
          raw,
          customTitle
        );
        if (items.length === 0) {
          setImportMessage('No embeddable videos found in that YouTube playlist.');
          return;
        }
        onAddItemsToChannel(editingChannel.id, items, 'end');
        setImportMessage(
          `Imported ${items.length} YouTube episodes into CH ${editingChannel.number}!`
        );
        setCustomUrl('');
        setCustomTitle('');
        return;
      }

      if (videoId) {
        const mins = Math.max(1, Number.parseInt(customDurationMin, 10) || 30);
        const item = await fetchYoutubeSingleVideoOembed(
          raw,
          customTitle,
          mins * 60,
          customIsLive
        );
        if (!item) {
          setImportMessage('Could not parse that YouTube link.');
          return;
        }
        onAddItemsToChannel(editingChannel.id, [item], 'next');
        setImportMessage(
          `Queued ${item.isLive ? '🔴 LIVE stream' : 'YouTube video'} "${item.title}" Up Next on CH ${editingChannel.number}!`
        );
        setCustomUrl('');
        setCustomTitle('');
        setCustomIsLive(false);
        return;
      }

      // Otherwise treat as Internet Archive URL / identifier / direct MP4
      const items = await fetchSingleArchiveItem(raw, customTitle);
      if (items.length === 0) {
        setImportMessage(
          'No browser-playable MP4 files found at that Archive.org item or URL.'
        );
        return;
      }
      onAddItemsToChannel(editingChannel.id, items, 'end');
      setImportMessage(
        `Added ${items.length} Archive.org item(s) to CH ${editingChannel.number}!`
      );
      setCustomUrl('');
      setCustomTitle('');
    } finally {
      setImportingUrl(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Programme Director"
      onClick={onClose}
    >
      <div
        className={`programme-modal prog-theme-${uiMode}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="epg-header">
          <div className="epg-header-title">
            <span className="epg-sun-mark">☀</span>
            <div>
              <h2>DAILY PROGRAMME DIRECTOR</h2>
              <p>
                {isDiscovering && discoveryProgress
                  ? `Scanning Archive.org & YouTube: ${discoveryProgress.activeLabel} (${discoveryProgress.done}/${discoveryProgress.total}) • ${discoveryProgress.totalItems} items found`
                  : `${allDiscoveredItems.length} episodes, movies, YouTube videos & live streams ready`}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Daily Programme Director"
          >
            <X size={20} />
          </button>
        </div>

        {/* Channel Picker Strip */}
        <div className="prog-channel-strip">
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className={`prog-ch-tab ${
                ch.id === editingChannel.id ? 'is-active' : ''
              }`}
              onClick={() => setSelectedChannelId(ch.id)}
            >
              <span
                className="prog-ch-dot"
                style={{ backgroundColor: ch.accentColor }}
              />
              <strong>CH {ch.number}</strong>
              <span>{ch.name}</span>
              <small>({(playlistsByChannel[ch.id] ?? []).length})</small>
            </button>
          ))}
        </div>

        {/* Mode Sub-Tabs */}
        <div className="prog-subtabs">
          <button
            type="button"
            className={tab === 'lineup' ? 'is-active' : ''}
            onClick={() => setTab('lineup')}
          >
            Today&apos;s Lineup ({activePlaylist.length})
          </button>
          <button
            type="button"
            className={tab === 'discover' ? 'is-active' : ''}
            onClick={() => setTab('discover')}
          >
            Discover YouTube Lives, Videos &amp; Archive
          </button>
          <button
            type="button"
            className={tab === 'shows' ? 'is-active' : ''}
            onClick={() => setTab('shows')}
          >
            Show Roster &amp; Custom Links
          </button>
        </div>

        {/* TAB 1: Today's Lineup */}
        {tab === 'lineup' && (
          <div className="prog-panel">
            <div className="prog-toolbar">
              <div className="prog-toolbar-meta">
                <span
                  className={`prog-mode-pill ${
                    channelConfig.mode === 'custom' ? 'pill-custom' : 'pill-auto'
                  }`}
                >
                  {channelConfig.mode === 'custom'
                    ? 'Custom Edited Queue'
                    : 'Auto Daily Rotation'}
                </span>
                <span>
                  {activePlaylist.length} slots •{' '}
                  {formatDuration(totalLoopDurationSec)} daily cycle
                </span>
              </div>
              <div className="prog-toolbar-actions">
                <button
                  type="button"
                  className="prog-btn"
                  onClick={() => onShuffleChannel(editingChannel.id)}
                  title="Pick fresh episodes and shuffle today's order"
                >
                  <Shuffle size={14} />
                  <span>Shuffle Today</span>
                </button>
                <button
                  type="button"
                  className="prog-btn"
                  onClick={onRescanSources}
                  disabled={isDiscovering}
                  title="Re-scan Archive.org & YouTube for fresh episodes and live streams"
                >
                  <RefreshCw size={14} className={isDiscovering ? 'spin-slow' : ''} />
                  <span>{isDiscovering ? 'Scanning...' : 'Re-Scan'}</span>
                </button>
                <button
                  type="button"
                  className="prog-btn prog-btn-warn"
                  onClick={() => onResetChannelToAuto(editingChannel.id)}
                  title="Restore automatic daily syndication schedule"
                >
                  <RotateCcw size={14} />
                  <span>Reset Auto</span>
                </button>
              </div>
            </div>

            <div className="prog-slot-list">
              {previewRows.map((row) => (
                <div
                  key={`${row.program.id}-${row.index}`}
                  className={`prog-slot-row ${
                    row.isCurrent ? 'is-current' : ''
                  } ${row.isNext ? 'is-next' : ''}`}
                >
                  <div className="prog-slot-timecol">
                    <span className="prog-slot-index">
                      {String(row.index + 1).padStart(2, '0')}
                    </span>
                    <span className="prog-slot-clock">
                      {formatClockTime(row.slotStartMs)}
                    </span>
                    {row.isCurrent && (
                      <span className="prog-badge-live">ON AIR</span>
                    )}
                    {!row.isCurrent && row.isNext && (
                      <span className="prog-badge-next">UP NEXT</span>
                    )}
                  </div>

                  <div className="prog-slot-main">
                    <div className="prog-slot-title">{row.program.title}</div>
                    <div className="prog-slot-sub">
                      {row.program.episodeTitle && (
                        <span>{row.program.episodeTitle} • </span>
                      )}
                      <span>
                        {row.program.isLive
                          ? `${formatDuration(row.program.durationSec)} live block`
                          : formatDuration(row.program.durationSec)}
                      </span>
                      <span> • </span>
                      {renderSourceBadge(row.program)}
                    </div>
                  </div>

                  <div className="prog-slot-controls">
                    <button
                      type="button"
                      className="prog-row-btn prog-air-now"
                      onClick={() => onAirSlotNow(editingChannel.id, row.index)}
                      title="Start airing this item right now on TV"
                    >
                      <Play size={13} />
                      <span>Air Now</span>
                    </button>
                    <button
                      type="button"
                      className="prog-row-icon"
                      onClick={() => onMoveSlot(editingChannel.id, row.index, -1)}
                      disabled={row.index === 0}
                      aria-label="Move Up"
                      title="Move earlier in schedule"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="prog-row-icon"
                      onClick={() => onMoveSlot(editingChannel.id, row.index, 1)}
                      disabled={row.index === previewRows.length - 1}
                      aria-label="Move Down"
                      title="Move later in schedule"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="prog-row-icon prog-row-del"
                      onClick={() => onRemoveSlot(editingChannel.id, row.index)}
                      disabled={previewRows.length <= 1}
                      aria-label="Remove from lineup"
                      title="Remove from daily lineup"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: Discover & Library */}
        {tab === 'discover' && (
          <div className="prog-panel">
            {/* On-demand Live Search across YouTube Live, Regular YouTube Videos & Archive.org */}
            <div className="prog-live-search-box">
              <div className="prog-box-title">
                <Search size={15} />
                <span>
                  Search YouTube Live Streams, Regular YouTube Videos &amp;
                  Archive.org
                </span>
              </div>
              <div className="prog-search-row">
                <input
                  type="text"
                  value={liveQuery}
                  onChange={(e) => setLiveQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleLiveSearch();
                  }}
                  placeholder='Try "SpongeBob", "Tom and Jerry 24/7", "Looney Tunes", "Scooby-Doo", "Yu-Gi-Oh"...'
                  className="prog-input"
                />
                <button
                  type="button"
                  className="prog-btn prog-btn-primary"
                  onClick={() => void handleLiveSearch()}
                  disabled={liveSearching}
                >
                  {liveSearching ? 'Searching...' : 'Search'}
                </button>
              </div>
              <div className="mini-segmented">
                <button
                  type="button"
                  className={liveMode === 'all' ? 'is-selected' : ''}
                  onClick={() => setLiveMode('all')}
                >
                  All Sources
                </button>
                <button
                  type="button"
                  className={liveMode === 'yt-live' ? 'is-selected' : ''}
                  onClick={() => setLiveMode('yt-live')}
                >
                  🔴 YT Live
                </button>
                <button
                  type="button"
                  className={liveMode === 'yt-video' ? 'is-selected' : ''}
                  onClick={() => setLiveMode('yt-video')}
                >
                  ▶ YT Videos
                </button>
                <button
                  type="button"
                  className={liveMode === 'series' ? 'is-selected' : ''}
                  onClick={() => setLiveMode('series')}
                >
                  Archive Series
                </button>
                <button
                  type="button"
                  className={liveMode === 'movie' ? 'is-selected' : ''}
                  onClick={() => setLiveMode('movie')}
                >
                  Movies
                </button>
              </div>

              {liveStatus && <div className="prog-status-msg">{liveStatus}</div>}

              {liveResults.length > 0 && (
                <div className="prog-live-results">
                  <div className="prog-live-results-head">
                    <span>Playable Matches ({liveResults.length})</span>
                    <button
                      type="button"
                      className="prog-btn prog-btn-primary"
                      onClick={handleTrackSearchSeries}
                    >
                      <Plus size={14} />
                      <span>Track on CH {editingChannel.number}</span>
                    </button>
                  </div>
                  <div className="prog-mini-list">
                    {liveResults.slice(0, 20).map((item) => (
                      <div key={item.id} className="prog-lib-row">
                        <div className="prog-slot-main">
                          <div className="prog-slot-title">{item.title}</div>
                          <div className="prog-slot-sub">
                            {item.episodeTitle ? `${item.episodeTitle} • ` : ''}
                            {item.isLive
                              ? 'Live Stream'
                              : formatDuration(item.durationSec)}{' '}
                            • {renderSourceBadge(item)}
                          </div>
                        </div>
                        <div className="prog-slot-controls">
                          <button
                            type="button"
                            className="prog-row-btn"
                            onClick={() =>
                              onAddItemsToChannel(editingChannel.id, [item], 'next')
                            }
                          >
                            + Up Next
                          </button>
                          <button
                            type="button"
                            className="prog-row-btn"
                            onClick={() =>
                              onAddItemsToChannel(editingChannel.id, [item], 'end')
                            }
                          >
                            + Append
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Discovered & Verified Pool Browser */}
            <div className="prog-library-box">
              <div className="prog-search-row">
                <select
                  value={librarySourceFilter}
                  onChange={(e) =>
                    setLibrarySourceFilter(e.target.value as SourceFilter)
                  }
                  className="prog-select prog-select-sm"
                  aria-label="Filter by source type"
                >
                  <option value="ALL">All Sources</option>
                  <option value="YT_LIVE">🔴 YouTube Live Streams</option>
                  <option value="YT_VIDEO">▶ Regular YouTube Videos</option>
                  <option value="ARCHIVE">Archive.org Episodes &amp; Movies</option>
                </select>
                <select
                  value={libraryShowFilter}
                  onChange={(e) => setLibraryShowFilter(e.target.value)}
                  className="prog-select"
                  aria-label="Filter by show"
                >
                  <option value="ALL">
                    All Shows ({allDiscoveredItems.length} items)
                  </option>
                  {discoveredShowNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={libraryFilter}
                  onChange={(e) => setLibraryFilter(e.target.value)}
                  placeholder="Filter by title or S01E02..."
                  className="prog-input"
                />
              </div>

              <div className="prog-slot-list prog-library-list">
                {filteredLibrary.length === 0 ? (
                  <div className="prog-empty-state">
                    No items match that filter.
                  </div>
                ) : (
                  filteredLibrary.map((item) => (
                    <div key={item.id} className="prog-lib-row">
                      <div className="prog-slot-main">
                        <div className="prog-slot-title">{item.title}</div>
                        <div className="prog-slot-sub">
                          {item.episodeTitle ? `${item.episodeTitle} • ` : ''}
                          {item.isLive
                            ? `${formatDuration(item.durationSec)} live block`
                            : formatDuration(item.durationSec)}{' '}
                          • {renderSourceBadge(item)}
                        </div>
                      </div>
                      <div className="prog-slot-controls">
                        <button
                          type="button"
                          className="prog-row-btn"
                          onClick={() =>
                            onAddItemsToChannel(editingChannel.id, [item], 'next')
                          }
                        >
                          + Up Next
                        </button>
                        <button
                          type="button"
                          className="prog-row-btn"
                          onClick={() =>
                            onAddItemsToChannel(editingChannel.id, [item], 'end')
                          }
                        >
                          + Append
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Show Roster & Custom URLs */}
        {tab === 'shows' && (
          <div className="prog-panel">
            <div className="prog-roster-box">
              <div className="prog-box-title">
                <span>
                  CH {editingChannel.number} Show Rotation Mix (Toggle Shows ON/OFF)
                </span>
              </div>
              <p className="prog-helper-copy">
                Toggle which cartoons or movies rotate automatically into today&apos;s
                schedule on {editingChannel.name}. Changes take effect immediately.
              </p>
              <div className="prog-show-chips">
                {channelSeeds.map((seed) => {
                  const key = normalize(seed.title);
                  const enabled = !disabledSet.has(key);
                  const foundCount = (discoverySnapshot.byShow[key] ?? []).length;
                  const isExtra = extraShowKeys.has(key);
                  return (
                    <div
                      key={seed.title}
                      className={`prog-show-chip ${enabled ? 'is-on' : 'is-off'}`}
                    >
                      <button
                        type="button"
                        className="prog-chip-toggle"
                        onClick={() =>
                          onToggleShowSeed(editingChannel.id, seed.title)
                        }
                      >
                        <span className="prog-chip-check">
                          {enabled ? '✓' : '○'}
                        </span>
                        <span>{seed.title}</span>
                        {foundCount > 0 && (
                          <small className="prog-chip-count">
                            {foundCount} items
                          </small>
                        )}
                      </button>
                      {isExtra && (
                        <button
                          type="button"
                          className="prog-chip-remove"
                          onClick={() =>
                            onRemoveExtraShowSeed(editingChannel.id, seed.title)
                          }
                          aria-label={`Remove ${seed.title}`}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="prog-live-search-box">
              <div className="prog-box-title">
                <Link2 size={15} />
                <span>
                  Add YouTube Live Stream, Regular YouTube Video, Playlist, or
                  Archive.org Link
                </span>
              </div>
              <p className="prog-helper-copy">
                Paste any YouTube watch URL, <code>youtube.com/live/...</code>{' '}
                live stream URL (no API key needed), YouTube playlist URL, or
                Internet Archive <code>/details/...</code> / <code>.mp4</code>{' '}
                link.
              </p>
              <div className="prog-url-grid">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomUrl(val);
                    if (isYoutubeLiveUrl(val)) {
                      setCustomIsLive(true);
                    }
                  }}
                  placeholder="https://www.youtube.com/live/... or watch?v=... or archive.org/details/..."
                  className="prog-input"
                />
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Optional title override (auto-detected if blank)"
                  className="prog-input"
                />
                <div className="prog-url-bottom">
                  <div className="prog-url-options">
                    <label className="prog-dur-label">
                      <span>
                        {customIsLive ? 'Live Block (min):' : 'Video Length (min):'}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={240}
                        value={customDurationMin}
                        onChange={(e) => setCustomDurationMin(e.target.value)}
                        className="prog-dur-input"
                      />
                    </label>
                    <label className="prog-live-check">
                      <input
                        type="checkbox"
                        checked={customIsLive}
                        onChange={(e) => setCustomIsLive(e.target.checked)}
                      />
                      <span>🔴 YouTube Live Stream (24/7)</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    className="prog-btn prog-btn-primary"
                    onClick={() => void handleImportUrl()}
                    disabled={importingUrl || !customUrl.trim()}
                  >
                    <Plus size={14} />
                    <span>
                      {importingUrl
                        ? 'Importing...'
                        : `Add to CH ${editingChannel.number}`}
                    </span>
                  </button>
                </div>
              </div>
              {importMessage && (
                <div className="prog-status-msg">{importMessage}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
