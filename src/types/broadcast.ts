export type MediaSourceType = 'archive' | 'youtube';
export type UIMode = 'skeuomorphic' | 'modern';
export type VcrIntensity = 'subtle' | 'classic';
export type ChannelId =
  | 'ray-prime'
  | 'ray-toons'
  | 'solar-plex'
  | 'ray-action'
  | 'ray-holiday';

export interface MediaItem {
  id: string;
  title: string;
  episodeTitle?: string;
  sourceType: MediaSourceType;
  /** Direct Archive.org MP4 URL or YouTube Video ID */
  src: string;
  /** Verified Archive.org MP4 backup if YouTube embed fails */
  fallbackArchiveSrc?: string;
  /** Optional clip offset in seconds inside longer archival tapes */
  clipStart?: number;
  durationSec: number;
  /** Known TMDB id (0 = unknown → resolved at runtime via TMDB search by title) */
  tmdbId: number;
  tmdbType: 'tv' | 'movie';
  releaseYear: number;
  ageRating: string;
  /** Parsed season number for discovered series episodes */
  season?: number;
  /** Parsed episode number for discovered series episodes */
  episode?: number;
  /** Where this programme came from */
  origin?: 'static' | 'archive' | 'youtube';
  /** Archive.org item identifier or YouTube playlist id the file came from */
  sourceCollection?: string;
  /** True when the YouTube video is an active 24/7 live stream (joins at live edge, no seek) */
  isLive?: boolean;
}

export interface ChannelDefinition {
  id: ChannelId;
  number: string;
  name: string;
  shortName: string;
  tagline: string;
  accentColor: string;
  secondaryColor: string;
  dayOffsetSec: number;
  isHolidayOnly?: boolean;
  playlistIds: string[];
}

export interface ScheduledSlot {
  channelId: ChannelId;
  program: MediaItem;
  nextProgram: MediaItem;
  slotStartMs: number;
  slotEndMs: number;
  nextSlotStartMs: number;
  /** Seconds elapsed since the start of this slot (includes opening bumper) */
  elapsedSec: number;
  /** Seconds remaining until the end of this slot */
  remainingSec: number;
  /** Total duration of this slot including bumper */
  slotDurationSec: number;
  /** Seek timestamp in seconds inside the video file (accounts for clipStart & bumper) */
  videoSeekSec: number;
  /** True during the opening 10s station ID bumper window */
  isPlayingBumper: boolean;
  /** True during the final 45s (down to 5s remaining) of a programme */
  showUpNextOverlay: boolean;
}

export interface EpgSlotEntry {
  channelId: ChannelId;
  program: MediaItem;
  slotStartMs: number;
  slotEndMs: number;
  isCurrent: boolean;
}

export interface TmdbMetadata {
  tmdbId: number;
  tmdbType: 'tv' | 'movie';
  title: string;
  overview: string;
  releaseYear: number;
  voteAverage: number;
  genres: string[];
  tagline?: string;
  posterUrl: string;
  backdropUrl: string;
  /** Episode-level details (when season/episode could be matched on TMDB) */
  episodeName?: string;
  episodeOverview?: string;
  source: 'tmdb-live' | 'fallback';
}

export interface RayTVSettings {
  uiMode: UIMode;
  holidayEnabled: boolean;
  vcrEffectEnabled: boolean;
  vcrIntensity: VcrIntensity;
  channelBugEnabled: boolean;
  upNextEnabled: boolean;
  soundEffectsEnabled: boolean;
  /** Extra YouTube playlists, one per line: "<channel number> <playlist id or URL>" */
  customYoutubePlaylists: string;
}

export const DEFAULT_SETTINGS: RayTVSettings = {
  uiMode: 'skeuomorphic',
  holidayEnabled: true,
  vcrEffectEnabled: true,
  vcrIntensity: 'subtle',
  channelBugEnabled: true,
  upNextEnabled: true,
  soundEffectsEnabled: true,
  customYoutubePlaylists: '',
};
