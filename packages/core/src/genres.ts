/**
 * The genres achievements count. Each groups one or more of IGDB's 23 genres, so a real-time
 * and a turn-based strategy game don't count as two different genres.
 */
export const GENRES = [
  "rpg",
  "shooter",
  "platformer",
  "puzzle",
  "strategy",
  "fighting",
  "hack-and-slash",
  "racing",
  "sports",
  "adventure",
  "simulation",
  "arcade",
  "music",
  "tabletop",
  "indie",
] as const;
export type Genre = (typeof GENRES)[number];

export const GENRE_LABELS: Record<Genre, string> = {
  rpg: "RPG",
  shooter: "Shooter",
  platformer: "Platformer",
  puzzle: "Puzzle",
  strategy: "Strategy",
  fighting: "Fighting",
  "hack-and-slash": "Hack and slash",
  racing: "Racing",
  sports: "Sports",
  adventure: "Adventure",
  simulation: "Simulation",
  arcade: "Arcade",
  music: "Music",
  tabletop: "Tabletop",
  indie: "Indie",
};

const IGDB_GENRES: Readonly<Record<string, Genre>> = {
  "Role-playing (RPG)": "rpg",
  Shooter: "shooter",
  Platform: "platformer",
  Puzzle: "puzzle",
  Strategy: "strategy",
  "Real Time Strategy (RTS)": "strategy",
  "Turn-based strategy (TBS)": "strategy",
  Tactical: "strategy",
  MOBA: "strategy",
  Fighting: "fighting",
  "Hack and slash/Beat 'em up": "hack-and-slash",
  Racing: "racing",
  Sport: "sports",
  Adventure: "adventure",
  "Point-and-click": "adventure",
  "Visual Novel": "adventure",
  Simulator: "simulation",
  Arcade: "arcade",
  Pinball: "arcade",
  Music: "music",
  "Card & Board Game": "tabletop",
  "Quiz/Trivia": "tabletop",
  Indie: "indie",
};

/** The genres of a game, from its catalog genre names. Names the app doesn't know are skipped. */
export function genresOf(catalogGenres: readonly string[]): Genre[] {
  const genres = new Set<Genre>();
  for (const name of catalogGenres) {
    const genre = IGDB_GENRES[name];
    if (genre) genres.add(genre);
  }
  return [...genres];
}

/**
 * How many genres a player's finished games cover when each game counts for one genre only, so
 * finishing a single role-playing shooter doesn't cover two. This is a maximum matching of games
 * to genres, found with augmenting paths: a game takes a free genre, or takes one from a game
 * that can move to another.
 */
export function genresCovered(games: readonly (readonly Genre[])[]): number {
  const gameFor = new Map<Genre, number>();
  const assign = (game: number, tried: Set<Genre>): boolean => {
    for (const genre of games[game] ?? []) {
      if (tried.has(genre)) continue;
      tried.add(genre);
      const holder = gameFor.get(genre);
      if (holder === undefined || assign(holder, tried)) {
        gameFor.set(genre, game);
        return true;
      }
    }
    return false;
  };
  games.forEach((_, game) => assign(game, new Set()));
  return gameFor.size;
}
