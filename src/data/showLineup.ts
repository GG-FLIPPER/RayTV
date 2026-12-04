import type { ChannelId } from '../types/broadcast';

export type ShowKind = 'series' | 'movie' | 'special';

/**
 * A "show seed" tells the discovery engine what to look for.
 * The engine searches Archive.org (and YouTube when a key is set), opens each
 * matching collection, and keeps only real episode/movie files for that title.
 */
export interface ShowSeed {
  /** Canonical show / film title (used for search, matching, and TMDB lookup) */
  title: string;
  kind: ShowKind;
  /** Alternate spellings that may appear in titles / file names */
  aliases?: string[];
  /** First air / release year (helps TMDB disambiguation) */
  year: number;
  /** Canonical TMDB ID (0 = resolve via TMDB search) */
  tmdbId: number;
  tmdbType: 'tv' | 'movie';
  /** Accepted runtime window in seconds */
  minSec: number;
  maxSec: number;
  ageRating: string;
  /** YouTube playlists known to hold full episodes (needs YouTube API key) */
  youtubePlaylistIds?: string[];
  /** Max episodes kept per show in the pool */
  maxEpisodes?: number;
}

const HALF_HOUR: Pick<ShowSeed, 'minSec' | 'maxSec'> = { minSec: 540, maxSec: 1680 };
const ELEVEN_MIN: Pick<ShowSeed, 'minSec' | 'maxSec'> = { minSec: 300, maxSec: 1680 };
const SHORTS: Pick<ShowSeed, 'minSec' | 'maxSec'> = { minSec: 240, maxSec: 1100 };
const FEATURE: Pick<ShowSeed, 'minSec' | 'maxSec'> = { minSec: 3400, maxSec: 9600 };
const SPECIAL: Pick<ShowSeed, 'minSec' | 'maxSec'> = { minSec: 300, maxSec: 4900 };

export const CHANNEL_LINEUPS: Record<ChannelId, ShowSeed[]> = {
  // CH 03 — flagship 2000s variety (Nick & Disney afternoon mix)
  'ray-prime': [
    { title: 'SpongeBob SquarePants', kind: 'series', year: 1999, tmdbId: 387, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: 'The Fairly OddParents', aliases: ['Fairly OddParents', 'Fairly Odd Parents'], kind: 'series', year: 2001, tmdbId: 4301, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'The Adventures of Jimmy Neutron', aliases: ['Jimmy Neutron'], kind: 'series', year: 2002, tmdbId: 1966, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Invader Zim', kind: 'series', year: 2001, tmdbId: 1769, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Hey Arnold!', aliases: ['Hey Arnold'], kind: 'series', year: 1996, tmdbId: 1202, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Kim Possible', kind: 'series', year: 2002, tmdbId: 1869, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Danny Phantom', kind: 'series', year: 2004, tmdbId: 2107, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Rugrats', kind: 'series', year: 1991, tmdbId: 1005, tmdbType: 'tv', ageRating: 'TV-Y', ...HALF_HOUR },
  ],
  // CH 07 — Cartoon Cartoons all day
  'ray-toons': [
    { title: 'Courage the Cowardly Dog', kind: 'series', year: 1999, tmdbId: 8285, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: 'The Powerpuff Girls', aliases: ['Powerpuff Girls'], kind: 'series', year: 1998, tmdbId: 2034, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: "Dexter's Laboratory", aliases: ['Dexters Laboratory', 'Dexter s Laboratory'], kind: 'series', year: 1996, tmdbId: 1417, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: 'Ed, Edd n Eddy', aliases: ["Ed Edd 'n Eddy", 'Ed Edd n Eddy'], kind: 'series', year: 1999, tmdbId: 607, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: 'Codename: Kids Next Door', aliases: ['Codename Kids Next Door', 'Kids Next Door'], kind: 'series', year: 2002, tmdbId: 2108, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: "Foster's Home for Imaginary Friends", aliases: ['Fosters Home for Imaginary Friends', 'Foster s Home For Imaginary Friends'], kind: 'series', year: 2004, tmdbId: 2287, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'The Grim Adventures of Billy & Mandy', aliases: ['Grim Adventures of Billy and Mandy', 'Billy and Mandy', 'Billy & Mandy'], kind: 'series', year: 2001, tmdbId: 2031, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Johnny Bravo', kind: 'series', year: 1997, tmdbId: 2130, tmdbType: 'tv', ageRating: 'TV-Y7', ...ELEVEN_MIN },
    { title: 'Looney Tunes', aliases: ['Merrie Melodies'], kind: 'series', year: 1930, tmdbId: 552, tmdbType: 'tv', ageRating: 'TV-G', maxEpisodes: 120, ...SHORTS },
  ],
  // CH 11 — 90s/2000s animated movies
  'solar-plex': [
    { title: 'The SpongeBob SquarePants Movie', aliases: ['SpongeBob SquarePants Movie'], kind: 'movie', year: 2004, tmdbId: 11836, tmdbType: 'movie', ageRating: 'PG', ...FEATURE },
    { title: 'The Iron Giant', aliases: ['Iron Giant'], kind: 'movie', year: 1999, tmdbId: 10386, tmdbType: 'movie', ageRating: 'PG', ...FEATURE },
    { title: 'The Powerpuff Girls Movie', aliases: ['Powerpuff Girls Movie'], kind: 'movie', year: 2002, tmdbId: 13654, tmdbType: 'movie', ageRating: 'PG', ...FEATURE },
    { title: 'Scooby-Doo on Zombie Island', aliases: ['Scooby Doo on Zombie Island'], kind: 'movie', year: 1998, tmdbId: 13151, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
    { title: 'Scooby-Doo and the Alien Invaders', aliases: ['Scooby Doo Alien Invaders'], kind: 'movie', year: 2000, tmdbId: 16292, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
    { title: 'Scooby-Doo and the Cyber Chase', aliases: ['Scooby Doo Cyber Chase'], kind: 'movie', year: 2001, tmdbId: 16390, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
    { title: 'Batman: Mask of the Phantasm', aliases: ['Mask of the Phantasm'], kind: 'movie', year: 1993, tmdbId: 14919, tmdbType: 'movie', ageRating: 'PG', ...FEATURE },
    { title: 'Batman Beyond: Return of the Joker', aliases: ['Return of the Joker'], kind: 'movie', year: 2000, tmdbId: 16234, tmdbType: 'movie', ageRating: 'PG-13', ...FEATURE },
    { title: "Ed, Edd n Eddy's Big Picture Show", aliases: ['Big Picture Show'], kind: 'movie', year: 2009, tmdbId: 27255, tmdbType: 'movie', ageRating: 'TV-Y7', ...FEATURE },
    { title: "Cats Don't Dance", aliases: ['Cats Dont Dance'], kind: 'movie', year: 1997, tmdbId: 24662, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
    { title: 'The Brave Little Toaster', aliases: ['Brave Little Toaster'], kind: 'movie', year: 1987, tmdbId: 14749, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
    { title: 'Jimmy Neutron: Boy Genius', aliases: ['Jimmy Neutron Boy Genius'], kind: 'movie', year: 2001, tmdbId: 12589, tmdbType: 'movie', ageRating: 'G', ...FEATURE },
  ],
  // CH 19 — action / Toonami / Kids' WB
  'ray-action': [
    { title: 'Jackie Chan Adventures', kind: 'series', year: 2000, tmdbId: 240, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'X-Men: Evolution', aliases: ['X-Men Evolution', 'Xmen Evolution'], kind: 'series', year: 2000, tmdbId: 4551, tmdbType: 'tv', ageRating: 'TV-Y7-FV', ...HALF_HOUR },
    { title: 'Static Shock', kind: 'series', year: 2000, tmdbId: 1877, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Samurai Jack', kind: 'series', year: 2001, tmdbId: 2723, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Avatar: The Last Airbender', aliases: ['Avatar The Last Airbender'], kind: 'series', year: 2005, tmdbId: 246, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Teen Titans', kind: 'series', year: 2003, tmdbId: 604, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Ben 10', kind: 'series', year: 2005, tmdbId: 4686, tmdbType: 'tv', ageRating: 'TV-Y7', ...HALF_HOUR },
    { title: 'Justice League', kind: 'series', year: 2001, tmdbId: 1618, tmdbType: 'tv', ageRating: 'TV-PG', ...HALF_HOUR },
  ],
  // CH 25 — holiday specials (plus Christmas episodes harvested from every other channel)
  'ray-holiday': [
    { title: 'How the Grinch Stole Christmas!', aliases: ['How the Grinch Stole Christmas'], kind: 'special', year: 1966, tmdbId: 13377, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: 'Frosty the Snowman', kind: 'special', year: 1969, tmdbId: 13675, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: 'Rudolph the Red-Nosed Reindeer', aliases: ['Rudolph the Red Nosed Reindeer'], kind: 'special', year: 1948, tmdbId: 51152, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: "Santa Claus Is Comin' to Town", aliases: ['Santa Claus Is Coming to Town'], kind: 'special', year: 1970, tmdbId: 13405, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: 'The Year Without a Santa Claus', aliases: ['Year Without a Santa Claus'], kind: 'special', year: 1974, tmdbId: 13676, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: 'A Garfield Christmas', aliases: ['Garfield Christmas'], kind: 'special', year: 1987, tmdbId: 35699, tmdbType: 'movie', ageRating: 'TV-G', ...SPECIAL },
    { title: 'The Snowman', kind: 'special', year: 1982, tmdbId: 13677, tmdbType: 'movie', ageRating: 'G', ...SPECIAL },
    { title: 'Christmas Cartoons', aliases: ['Christmas Cartoon', 'Xmas Cartoons'], kind: 'special', year: 1940, tmdbId: 0, tmdbType: 'movie', ageRating: 'TV-G', maxEpisodes: 40, ...SPECIAL },
  ],
};

/** Episode / file title keywords that mark a programme as holiday-themed. */
export const HOLIDAY_KEYWORDS =
  /\b(christmas|xmas|x-mas|holiday|holidays|santa|noel|snowman|snow day|winter|reindeer|sleigh|jingle|mistletoe|grinch|scrooge|nutcracker|yule|new year|gift|presents|elves|elf|north pole|frosty|hanukkah|kwanzaa)\b/i;
