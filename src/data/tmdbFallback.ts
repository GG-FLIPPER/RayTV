import { normalize } from '../services/discovery/text';
import type { TmdbMetadata } from '../types/broadcast';

function makePosterSvg(
  title: string,
  year: number,
  colorA: string,
  colorB: string,
  badge: string
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const words = safeTitle.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 15 && line) {
      lines.push(line.trim());
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) lines.push(line);

  const titleSvg = lines
    .slice(0, 4)
    .map(
      (l, idx) =>
        `<text x="150" y="${235 + idx * 30}" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-weight="800" font-size="22" fill="#ffffff">${l}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${colorA}"/>
        <stop offset="100%" stop-color="${colorB}"/>
      </linearGradient>
      <radialGradient id="sun" cx="50%" cy="32%" r="45%">
        <stop offset="0%" stop-color="#fff4b8" stop-opacity="0.95"/>
        <stop offset="55%" stop-color="#ffb800" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#ffb800" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="300" height="450" fill="url(#bg)"/>
    <circle cx="150" cy="128" r="95" fill="url(#sun)"/>
    <circle cx="150" cy="128" r="38" fill="#ffd447" opacity="0.9"/>
    <rect x="20" y="20" width="260" height="410" rx="14" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
    <rect x="85" y="38" width="130" height="24" rx="12" fill="rgba(0,0,0,0.45)"/>
    <text x="150" y="55" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="#ffd966">${badge}</text>
    ${titleSvg}
    <text x="150" y="392" text-anchor="middle" font-family="monospace" font-size="15" font-weight="700" fill="rgba(255,255,255,0.85)">${year} • RAYTV</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeFallbackEntry(
  tmdbType: 'tv' | 'movie',
  tmdbId: number,
  title: string,
  releaseYear: number,
  voteAverage: number,
  genres: string[],
  overview: string,
  colorA: string,
  colorB: string,
  tagline?: string
): TmdbMetadata {
  const poster = makePosterSvg(
    title,
    releaseYear,
    colorA,
    colorB,
    tmdbType === 'tv' ? 'SERIES' : 'FEATURE'
  );
  return {
    tmdbId,
    tmdbType,
    title,
    overview,
    releaseYear,
    voteAverage,
    genres,
    tagline,
    posterUrl: poster,
    backdropUrl: poster,
    source: 'fallback',
  };
}

const ENTRIES: TmdbMetadata[] = [
  makeFallbackEntry(
    'tv', 387, 'SpongeBob SquarePants', 1999, 7.6, ['Animation', 'Comedy', 'Family'],
    'Down in Bikini Bottom, an endlessly upbeat sea sponge who lives in a pineapple flips Krabby Patties and goes on surreal nautical adventures with Patrick Star and Sandy Cheeks.',
    '#0077b6', '#023e8a', 'Are ya ready, kids?'
  ),
  makeFallbackEntry(
    'tv', 4301, 'The Fairly OddParents', 2001, 7.4, ['Animation', 'Comedy', 'Family'],
    'Ten-year-old Timmy Turner is granted two bumbling fairy godparents, Cosmo and Wanda, whose wildly literal wish-granting turns Dimmsdale upside down.',
    '#db2777', '#15803d', 'Odd parents, fairly odd parents!'
  ),
  makeFallbackEntry(
    'tv', 1966, 'The Adventures of Jimmy Neutron', 2002, 7.1, ['Animation', 'Sci-Fi & Fantasy', 'Comedy'],
    'Boy genius Jimmy Neutron invents outrageous gadgets in Retroville alongside his robotic dog Goddard and best pals Carl and Sheen—usually saving the town from his own experiments.',
    '#0284c7', '#4c1d95', 'Gotta blast!'
  ),
  makeFallbackEntry(
    'tv', 1769, 'Invader Zim', 2001, 8.3, ['Animation', 'Sci-Fi & Fantasy', 'Comedy'],
    'Banished by the Irken Empire, loud-mouthed alien Zim disguises himself as a human kid with his malfunctioning robot GIR to conquer Earth while paranormal sleuth Dib tries to expose him.',
    '#15803d', '#4c1d95', 'Doom! Doom! Doom!'
  ),
  makeFallbackEntry(
    'tv', 1202, 'Hey Arnold!', 1996, 8.0, ['Animation', 'Comedy', 'Family'],
    'Football-headed fourth grader Arnold navigates big-city life with his grandparents, best friend Gerald, and secretly smitten rival Helga Pataki.',
    '#b45309', '#1e3a5f', 'Move it, football head!'
  ),
  makeFallbackEntry(
    'tv', 1869, 'Kim Possible', 2002, 7.5, ['Animation', 'Action & Adventure', 'Comedy'],
    'High school cheerleader Kim Possible balances homework with globe-trotting spy missions alongside best friend Ron Stoppable and naked mole-rat Rufus against Dr. Drakken and Shego.',
    '#15803d', '#0f172a', 'Call me, beep me!'
  ),
  makeFallbackEntry(
    'tv', 2107, 'Danny Phantom', 2004, 8.0, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'After an accident in his parents’ ghost portal, teenager Danny Fenton gains ghostly superpowers and defends Amity Park from spectral villains.',
    '#047857', '#0f172a', 'Going ghost!'
  ),
  makeFallbackEntry(
    'tv', 1005, 'Rugrats', 1991, 7.4, ['Animation', 'Comedy', 'Family'],
    'Adventurous toddler Tommy Pickles leads Chuckie, Phil, Lil, and Angelica on imaginative living-room expeditions seen from a baby’s-eye view.',
    '#0369a1', '#9a3412'
  ),
  makeFallbackEntry(
    'tv', 8285, 'Courage the Cowardly Dog', 1999, 8.3, ['Animation', 'Comedy', 'Mystery'],
    'A timid pink dog named Courage lives with Muriel and Eustace in the Middle of Nowhere, bravely rescuing them from bizarre monsters, aliens, and spooky curses.',
    '#5e1d7a', '#140c29', 'The things I do for love!'
  ),
  makeFallbackEntry(
    'tv', 2034, 'The Powerpuff Girls', 1998, 7.5, ['Animation', 'Action & Adventure', 'Comedy'],
    'Created from sugar, spice, everything nice, and Chemical X, kindergarten superheroes Blossom, Bubbles, and Buttercup save the city of Townsville before bedtime.',
    '#ec4899', '#0284c7', 'Saving the world before bedtime!'
  ),
  makeFallbackEntry(
    'tv', 1417, "Dexter's Laboratory", 1996, 7.6, ['Animation', 'Comedy', 'Sci-Fi & Fantasy'],
    'Boy genius Dexter builds world-changing inventions inside a vast secret laboratory hidden behind his bedroom bookcase—if only his sister Dee Dee would stop pressing the big red button.',
    '#2563eb', '#581c87', 'Omelette du fromage!'
  ),
  makeFallbackEntry(
    'tv', 607, 'Ed, Edd n Eddy', 1999, 7.8, ['Animation', 'Comedy', 'Family'],
    'Three suburban cul-de-sac pals—dim-witted Ed, clever Edd, and scheming Eddy—dream up slapstick scams to earn quarters for giant jawbreakers.',
    '#ca8a04', '#7c2d12'
  ),
  makeFallbackEntry(
    'tv', 2108, 'Codename: Kids Next Door', 2002, 7.5, ['Animation', 'Action & Adventure', 'Comedy'],
    'Five ten-year-old operatives led by Numbuh 1 wage a top-secret treehouse battle using 2x4 technology against tyrannical adults, dentists, and teenagers.',
    '#dc2626', '#1e293b', 'Kids Next Door, battle stations!'
  ),
  makeFallbackEntry(
    'tv', 2287, "Foster's Home for Imaginary Friends", 2004, 7.6, ['Animation', 'Comedy', 'Family'],
    'When eight-year-old Mac has to part with his mischievous imaginary friend Bloo, they discover Madame Foster’s bustling Victorian mansion full of outgrown imaginary friends.',
    '#2563eb', '#9333ea'
  ),
  makeFallbackEntry(
    'tv', 2031, 'The Grim Adventures of Billy & Mandy', 2001, 7.7, ['Animation', 'Comedy', 'Sci-Fi & Fantasy'],
    'After winning a limbo match against the Grim Reaper, goofy Billy and deadpan Mandy force Grim to be their eternal supernatural best friend.',
    '#4d7c0f', '#1c1917'
  ),
  makeFallbackEntry(
    'tv', 2130, 'Johnny Bravo', 1997, 7.3, ['Animation', 'Comedy'],
    'Sunglasses-wearing, pompadour-sporting Elvis-wannabe Johnny Bravo flexes through hilariously misguided attempts to charm everyone in Aron City.',
    '#ca8a04', '#18181b', 'Whoa, mama!'
  ),
  makeFallbackEntry(
    'tv', 552, 'Looney Tunes', 1930, 7.8, ['Animation', 'Comedy', 'Family'],
    'Bugs Bunny, Daffy Duck, Porky Pig, Wile E. Coyote, and the Road Runner deliver timeless golden-age slapstick animation.',
    '#b91c1c', '#1e3a8a', "That's all, folks!"
  ),
  makeFallbackEntry(
    'tv', 240, 'Jackie Chan Adventures', 2000, 7.9, ['Animation', 'Action & Adventure', 'Comedy'],
    'Archaeologist Jackie Chan, his energetic niece Jade, and his wisecracking Uncle race around the globe to recover twelve magical talismans before the Dark Hand can awaken Shendu.',
    '#b83214', '#1f1629', 'One more thing!'
  ),
  makeFallbackEntry(
    'tv', 4551, 'X-Men: Evolution', 2000, 8.1, ['Animation', 'Sci-Fi & Fantasy', 'Action & Adventure'],
    'Teenage mutants Cyclops, Jean Grey, Nightcrawler, Rogue, and Shadowcat balance Bayville High with secret hero training at Xavier Institute against the Brotherhood.',
    '#133a7a', '#091326'
  ),
  makeFallbackEntry(
    'tv', 1877, 'Static Shock', 2000, 7.8, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'High schooler Virgil Hawkins gains electromagnetic superpowers during Dakota’s Big Bang and takes to the skies on a manhole cover as the superhero Static.',
    '#1d4ed8', '#78350f', 'Put a shock to your system!'
  ),
  makeFallbackEntry(
    'tv', 2723, 'Samurai Jack', 2001, 8.4, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'Flung into a dystopian future ruled by the shapeshifting demon Aku, a lone honorable samurai wanders strange worlds searching for a time portal home.',
    '#991b1b', '#0f172a'
  ),
  makeFallbackEntry(
    'tv', 246, 'Avatar: The Last Airbender', 2005, 8.7, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'Young Airbender Aang awakens after a century frozen in ice and journeys with Katara and Sokka to master all four elements and restore balance against the Fire Nation.',
    '#0284c7', '#9a3412'
  ),
  makeFallbackEntry(
    'tv', 604, 'Teen Titans', 2003, 8.4, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'Robin, Starfire, Cyborg, Raven, and Beast Boy defend Jump City from their T-shaped island tower against Slade and an array of supervillains.',
    '#4338ca', '#7f1d1d', 'Titans, go!'
  ),
  makeFallbackEntry(
    'tv', 4686, 'Ben 10', 2005, 7.8, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'During a summer road trip with Grandpa Max and cousin Gwen, ten-year-old Ben Tennyson discovers the Omnitrix—an alien watch that transforms him into ten cosmic heroes.',
    '#15803d', '#09090b', "It's hero time!"
  ),
  makeFallbackEntry(
    'tv', 1618, 'Justice League', 2001, 8.3, ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    'Superman, Batman, Wonder Woman, The Flash, Green Lantern, Hawkgirl, and Martian Manhunter unite aboard the Watchtower to defend Earth.',
    '#1e40af', '#7f1d1d'
  ),
  makeFallbackEntry(
    'movie', 11836, 'The SpongeBob SquarePants Movie', 2004, 7.0, ['Animation', 'Comedy', 'Adventure'],
    'When King Neptune’s crown is stolen and Mr. Krabs is framed, SpongeBob and Patrick embark on a wild road trip to Shell City in the Patty Wagon.',
    '#0284c7', '#ca8a04', 'Bigger. Better. More absorbent.'
  ),
  makeFallbackEntry(
    'movie', 10386, 'The Iron Giant', 1999, 7.9, ['Animation', 'Science Fiction', 'Family'],
    'In 1957 Maine, curious nine-year-old Hogarth Hughes befriends an enormous gentle metal robot from outer space while hiding him from paranoid government agent Kent Mansley.',
    '#334155', '#0f172a', 'You are who you choose to be.'
  ),
  makeFallbackEntry(
    'movie', 13654, 'The Powerpuff Girls Movie', 2002, 6.6, ['Animation', 'Action', 'Family'],
    'The feature-length origin story revealing how Professor Utonium created Blossom, Bubbles, and Buttercup—and how they first clashed with Mojo Jojo to become Townsville’s heroes.',
    '#be185d', '#1d4ed8'
  ),
  makeFallbackEntry(
    'movie', 13151, 'Scooby-Doo on Zombie Island', 1998, 7.6, ['Animation', 'Mystery', 'Family'],
    'Mystery Inc. reunites to investigate a haunted Louisiana bayou plantation—only to discover for the very first time that the zombies and monsters are real.',
    '#166534', '#3b0764'
  ),
  makeFallbackEntry(
    'movie', 16292, 'Scooby-Doo and the Alien Invaders', 2000, 7.2, ['Animation', 'Mystery', 'Sci-Fi'],
    'Stranded in a desert town buzzing with UFO sightings, Shaggy and Scooby fall head over heels while uncovering an extraterrestrial conspiracy.',
    '#0f766e', '#312e81'
  ),
  makeFallbackEntry(
    'movie', 16390, 'Scooby-Doo and the Cyber Chase', 2001, 7.2, ['Animation', 'Mystery', 'Adventure'],
    'Zapped inside a video game modeled on their own mysteries, Scooby and the gang battle the Phantom Virus across ten digital levels.',
    '#1d4ed8', '#6b21a8'
  ),
  makeFallbackEntry(
    'movie', 14919, 'Batman: Mask of the Phantasm', 1993, 7.5, ['Animation', 'Action', 'Mystery'],
    'As a shadowy cloaked vigilante hunts Gotham’s crime bosses, Batman confronts both the Joker and the return of the woman he once almost gave up the cowl for.',
    '#7f1d1d', '#0f172a'
  ),
  makeFallbackEntry(
    'movie', 16234, 'Batman Beyond: Return of the Joker', 2000, 7.5, ['Animation', 'Action', 'Sci-Fi'],
    'In futuristic Neo-Gotham, new Batman Terry McGinnis faces the impossible return of the Clown Prince of Crime and uncovers Bruce Wayne’s darkest secret.',
    '#4c1d95', '#09090b'
  ),
  makeFallbackEntry(
    'movie', 27255, "Ed, Edd n Eddy's Big Picture Show", 2009, 8.0, ['Animation', 'Comedy', 'Adventure'],
    'After their biggest scam ever goes catastrophically wrong, the Eds flee the cul-de-sac on a chaotic road trip to find Eddy’s legendary older brother.',
    '#b45309', '#1e293b'
  ),
  makeFallbackEntry(
    'movie', 24662, "Cats Don't Dance", 1997, 7.0, ['Animation', 'Music', 'Comedy'],
    'Optimistic singing cat Danny travels to 1930s Hollywood determined to win a starring role alongside his animal friends despite diva Darla Dimple’s sabotage.',
    '#9d174d', '#1e1b4b'
  ),
  makeFallbackEntry(
    'movie', 14749, 'The Brave Little Toaster', 1987, 7.2, ['Animation', 'Adventure', 'Family'],
    'Five loyal household appliances set out across the wilderness to reunite with their beloved owner Rob in the big city.',
    '#c2410c', '#1e293b'
  ),
  makeFallbackEntry(
    'movie', 12589, 'Jimmy Neutron: Boy Genius', 2001, 6.0, ['Animation', 'Science Fiction', 'Family'],
    'When egg-shaped aliens kidnap every parent in Retroville, Jimmy Neutron and the town’s kids turn amusement park rides into rockets to launch a rescue mission.',
    '#0284c7', '#7c2d12'
  ),
  makeFallbackEntry(
    'movie', 13377, 'How the Grinch Stole Christmas!', 1966, 8.0, ['Animation', 'Family', 'Comedy'],
    'Perched high atop Mount Crumpit, the grouchy Grinch plots to steal every wreath, roast beast, and present from Whoville—only to discover Christmas means a little bit more.',
    '#1f6f3b', '#7c1522', 'His heart grew three sizes that day.'
  ),
  makeFallbackEntry(
    'movie', 13675, 'Frosty the Snowman', 1969, 7.2, ['Animation', 'Family', 'Fantasy'],
    'When a discarded silk top hat brings a jolly snowman to life, young Karen helps Frosty catch a train to the North Pole before the warm winter sun can melt him away.',
    '#1d6fa3', '#0d2240', 'Happy Birthday!'
  ),
  makeFallbackEntry(
    'movie', 13677, 'The Snowman', 1982, 7.9, ['Animation', 'Family', 'Fantasy'],
    'On a snowy Christmas Eve, a boy’s hand-built snowman awakens at midnight and carries him soaring across moonlit skies to a magical winter gathering.',
    '#163d6e', '#09172e', 'Walking in the air.'
  ),
  makeFallbackEntry(
    'movie', 51152, 'Rudolph the Red-Nosed Reindeer', 1948, 6.9, ['Animation', 'Family'],
    'Max Fleischer’s charming Technicolor holiday cartoon tells the classic tale of the young reindeer whose glowing red nose guides Santa’s sleigh through a foggy Christmas Eve.',
    '#9c1d2b', '#1b3b2c'
  ),
  makeFallbackEntry(
    'movie', 53602, 'Jack Frost', 1934, 6.8, ['Animation', 'Family', 'Fantasy'],
    'Painting autumn leaves with frosty brushstrokes, playful sprite Jack Frost warns a mischievous grizzly cub to hurry home before Old Man Winter arrives.',
    '#2a5f9e', '#10243d'
  ),
  makeFallbackEntry(
    'movie', 82990, 'Christmas Comes But Once a Year', 1936, 7.1, ['Animation', 'Family'],
    'Inventive Professor Grampy rescues Christmas morning at an orphanage by turning everyday household objects into dazzling handmade toys.',
    '#942937', '#1f3d2b'
  ),
  makeFallbackEntry(
    'movie', 26555, 'Scrooge', 1935, 7.0, ['Drama', 'Fantasy', 'Family'],
    'Seymour Hicks stars in an atmospheric adaptation of Charles Dickens’ A Christmas Carol as Ebenezer Scrooge encounters three spirits on Christmas Eve.',
    '#3e2c41', '#15111c'
  ),
  makeFallbackEntry(
    'movie', 24150, 'Santa Claus Conquers the Martians', 1964, 3.9, ['Comedy', 'Family', 'Science Fiction'],
    'Worried that Martian children have forgotten how to laugh and play, Martian leaders fly to Earth to kidnap Santa Claus in this retro holiday cult classic.',
    '#1e6b43', '#661428'
  ),
  makeFallbackEntry(
    'movie', 10378, 'Big Buck Bunny', 2008, 6.5, ['Animation', 'Comedy', 'Family'],
    'A gentle giant rabbit’s peaceful morning meadow is interrupted by three mischievous rodents in a classic 2008 3D open movie.',
    '#2d7d46', '#10291b'
  ),
];

export const TMDB_FALLBACK_MAP: Record<string, TmdbMetadata> = Object.fromEntries(
  ENTRIES.map((e) => [`${e.tmdbType}:${e.tmdbId}`, e])
);

const FALLBACK_BY_TITLE: Record<string, TmdbMetadata> = Object.fromEntries(
  ENTRIES.map((e) => [normalize(e.title), e])
);

export function getFallbackMetadata(
  tmdbType: 'tv' | 'movie',
  tmdbId: number,
  fallbackTitle?: string,
  fallbackYear?: number
): TmdbMetadata {
  if (tmdbId > 0) {
    const byId = TMDB_FALLBACK_MAP[`${tmdbType}:${tmdbId}`];
    if (byId) return byId;
  }
  if (fallbackTitle) {
    const byTitle = FALLBACK_BY_TITLE[normalize(fallbackTitle)];
    if (byTitle) return byTitle;
  }
  const title = fallbackTitle ?? 'RayTV Broadcast Feature';
  const year = fallbackYear ?? 2002;
  const poster = makePosterSvg(title, year, '#d97706', '#1e293b', 'RAYTV');
  return {
    tmdbId,
    tmdbType,
    title,
    overview: `${title} — streaming live on RayTV.`,
    releaseYear: year,
    voteAverage: 7.5,
    genres: ['Animation', 'Broadcast'],
    posterUrl: poster,
    backdropUrl: poster,
    source: 'fallback',
  };
}
