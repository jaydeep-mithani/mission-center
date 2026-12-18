import {
  DISCOVER_SHELVES,
  SHELF_MAX_PAGES,
  SHELF_PAGE_SIZE,
  platformFamily,
  type CatalogGame,
  type DiscoverDto,
  type DiscoverShelfId,
  type ShelfPageDto,
  type GameIntelDto,
  type GameMode,
  type ReleasePrecision,
} from "@mission-complete/core";
import { IMAGE_URL, OWN_GAME_TYPES, isTrackable } from "./igdb-common";
import { INTEL_FIELDS, toGameIntel, type IgdbIntel } from "./igdb-intel";
import {
  CatalogUnavailableError,
  TtlCache,
  isoDate,
  slugify,
  sortPlatforms,
  type CatalogProvider,
} from "./provider";

/**
 * IGDB (https://api-docs.igdb.com), the catalog behind Mission Complete. It needs a Twitch app's
 * client id and secret, which are swapped for an app access token. IGDB allows 4 requests a second,
 * so searches, games, lists and intel are cached.
 */

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const API_URL = "https://api.igdb.com/v4";
const REQUEST_TIMEOUT_MS = 8_000;
/** How long to wait before trying again when over IGDB's rate limit, doubled the second time. */
const RATE_LIMIT_WAIT_MS = 300;
const SEARCH_LIMIT = 20;

/**
 * Each search sends two queries, then ranks the results together:
 * - IGDB's own search. It matches whole words in names and alternative names ("botw", "gta 5"),
 *   but orders results by how well the name matches, so "zelda" can bury Breath of the Wild
 *   under fan games.
 * - The most-rated games whose slug contains every word typed. This finds half-typed words
 *   ("pokemon vio") and words in any order, which IGDB's search misses.
 */
const BEST_MATCHES = 50;
const POPULAR_MATCHES = 100;
/** Words past this many are left out of the slug query, to keep it quick. */
const MAX_SLUG_WORDS = 5;

const GAME_FIELDS = [
  "name",
  "slug",
  "first_release_date",
  "release_dates.date",
  "release_dates.date_format",
  "release_dates.status",
  "release_dates.platform",
  "release_dates.release_region",
  "game_status",
  "cover.image_id",
  "platforms.name",
  "genres.name",
  "game_modes",
  "multiplayer_modes.campaigncoop",
  "multiplayer_modes.offlinecoop",
  "multiplayer_modes.splitscreen",
  "multiplayer_modes.lancoop",
  "keywords",
  "game_type",
].join(", ");
/** Search and the discovery lists also ask for what ranks the results. */
const RANKED_FIELDS = `${GAME_FIELDS}, total_rating_count, hypes`;

/** IGDB's date formats (/v4/date_formats), by how exact they are. */
const DATE_PRECISIONS: Readonly<Record<number, ReleasePrecision>> = {
  0: "day",
  1: "month",
  2: "year",
  3: "quarter",
  4: "quarter",
  5: "quarter",
  6: "quarter",
  7: "tba",
};
/** Game statuses (/v4/game_statuses) of games that aren't out and may never be: cancelled, rumored. */
const NEVER_RELEASED = new Set([6, 7]);
/** The game status of a game whose online services have shut down. */
const OFFLINE = 5;
/** The release status (/v4/release_date_statuses) that dates a platform's servers shutting down. */
const RELEASE_OFFLINE = 4;
/** The release status of a platform the game was cancelled on. */
const RELEASE_CANCELLED = 5;
/** The release region (/v4/release_date_regions) of a release everywhere at once. */
const WORLDWIDE = 8;
/** IGDB's platform (/v4/platforms) for games played in a web browser. */
const WEB_BROWSER = 82;

/** IGDB's game modes (/v4/game_modes). */
const GAME_MODES: Readonly<Record<number, GameMode>> = {
  1: "single",
  2: "multiplayer",
  3: "coop",
  4: "split-screen",
  5: "mmo",
  6: "battle-royale",
};

/** How many games each list on Acquire shows. */
const SHELF_SIZE = 12;
/** "New arrivals" goes back this far. */
const NEW_ARRIVAL_DAYS = 60;
/** IGDB's popularity types (/v4/popularity_types): its players playing a game now, and visits to a game's page. */
const PLAYING_NOW = 3;
const PAGE_VISITS = 1;
/** "All-time greats" need this many ratings, so a handful of fans can't put a game there. */
const CLASSIC_MIN_RATINGS = 1000;
/** IGDB's theme for erotic games (/v4/themes). The lists and search ideas leave them out. */
const EROTIC_THEME = 42;
/**
 * Search ideas come from the games whose pages get the most visits, which is the closest IGDB
 * has to what players search for. Visits are easy to inflate, so ideas must also be games
 * plenty of players know: rated or followed by at least this many.
 */
const TRENDING_MIN_FANS = 100;
const TRENDING_SIZE = 5;
/** Page visits to read for search ideas, since most of the top ones don't qualify. */
const TRENDING_CANDIDATES = 60;
/** What every game on a list is: a game of its own, with a cover, and not erotic. */
const LISTABLE = `game_type = ${OWN_GAME_TYPES} & version_parent = null & cover != null & themes != (${EROTIC_THEME})`;

/**
 * IGDB keywords (/v4/keywords) that mark a game played against others, over and over. They only
 * count for games without a single-player mode: on a game with one, they usually describe its
 * multiplayer, as "matchmaking" does for Assassin's Creed IV Black Flag.
 */
const COMPETITIVE_KEYWORDS = new Set([
  1655, // esports
  38289, // e-sports
  286, // competitive
  46792, // competitive multiplayer
  9360, // ranked match
  25480, // online ranking
  6502, // matchmaking
  1247, // multiplayer online battle arena
  58740, // battle pass
  57382, // live service
]);
/** Keywords that mark a story to finish. They win over the competitive ones. */
const STORY_KEYWORDS = new Set([
  1379, // campaign
  3906, // story mode
  2426, // story rich
  283, // story driven
  4855, // branching storyline
  5541, // non-linear storytelling
]);
/** Keywords that mark a game run from its servers, even when played alone. */
const SERVICE_KEYWORDS = new Set([
  2385, // free-to-play
  27582, // always online
  57382, // live service
  5667, // discontinued mmo
]);
/** The keyword IGDB adds when only a game's multiplayer has shut down. */
const DEAD_MULTIPLAYER = 9927;
/** From this year, online games may call solo play on their servers a single-player mode. */
const SOLO_ONLINE_SINCE = 2013;
/**
 * Endless games whose IGDB data says otherwise. Most have a single-player mode on IGDB that is
 * really matches against bots, like Condition Zero's bot tour. The Xbox Counter-Strike has no
 * modes at all.
 */
const KNOWN_ENDLESS = new Set([
  242408, // Counter-Strike 2
  297, // Counter-Strike: Condition Zero
  76822, // Counter-Strike Neo
  266357, // Counter-Strike, the Xbox port
  7360, // Rainbow Six Siege
  11198, // Rocket League
  1279, // Hearthstone
  111469, // Among Us
  18866, // Dead by Daylight
]);
/**
 * Games with an ending that IGDB marks as an MMO or a battle royale: Forza Horizon 4's battle
 * royale was a side mode, and the others are marked by mistake.
 */
const KNOWN_FINITE = new Set([
  82090, // Forza Horizon 4
  2349, // Mario Kart 7
  19902, // Bad Piggies
  578, // Warhammer 40,000: Space Marine
  367, // Heroes of Might and Magic IV
]);
/** Shut-down games IGDB doesn't mark offline, or lists with a campaign that needed the servers too. */
const KNOWN_SHUT_DOWN = new Set([
  7687, // Battleborn, whose story missions needed the servers
  112870, // Spellbreak
  103367, // The Culling 2
  19853, // Duelyst
]);
/** Games IGDB marks offline that still play. */
const KNOWN_PLAYABLE = new Set([
  14389, // Friday the 13th: The Game, whose matches moved to players' own machines
  325, // Hellgate: London, whose single-player mode never needed the servers
]);

interface IgdbRelease {
  date?: number;
  date_format?: number;
  status?: number;
  platform?: number;
  release_region?: number;
}

interface IgdbGame {
  id: number;
  name: string;
  slug?: string;
  first_release_date?: number;
  release_dates?: IgdbRelease[];
  game_status?: number;
  cover?: { image_id?: string };
  platforms?: { id: number; name: string }[];
  genres?: { name: string }[];
  game_modes?: number[];
  multiplayer_modes?: {
    campaigncoop?: boolean;
    offlinecoop?: boolean;
    splitscreen?: boolean;
    lancoop?: boolean;
  }[];
  keywords?: number[];
  game_type?: number;
  /** How many critics and players have rated it. */
  total_rating_count?: number;
  /** Follows before release, which stands in for ratings on upcoming games. */
  hypes?: number;
}

/** Crowd-sourced play times, in seconds. */
interface IgdbTimeToBeat {
  game_id: number;
  /** The main story, without extras. */
  hastily?: number;
  /** The main game at a normal pace, with some extras. */
  normally?: number;
  /** Everything: 100%. */
  completely?: number;
}

interface IgdbMultiqueryResult<T> {
  name: string;
  result: T[];
}

export interface IgdbOptions {
  clientId: string;
  clientSecret: string;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class IgdbCatalog implements CatalogProvider {
  readonly source = "igdb";

  readonly #clientId: string;
  readonly #clientSecret: string;
  readonly #fetch: (input: string, init?: RequestInit) => Promise<Response>;
  readonly #now: () => number;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #searches: TtlCache<CatalogGame[]>;
  readonly #games: TtlCache<CatalogGame | null>;
  readonly #discovery: TtlCache<Omit<DiscoverDto, "source">>;
  readonly #pages: TtlCache<Omit<ShelfPageDto, "source" | "shelf">>;
  readonly #intel: TtlCache<GameIntelDto | null>;
  #token: { value: string; expiresAt: number } | null = null;
  #tokenRequest: Promise<string> | null = null;

  constructor(options: IgdbOptions) {
    this.#clientId = options.clientId;
    this.#clientSecret = options.clientSecret;
    // Wrapped so the global fetch is never called with a foreign `this`, which Workers reject.
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#now = options.now ?? Date.now;
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.#searches = new TtlCache(10 * 60_000, 500, this.#now);
    this.#games = new TtlCache(60 * 60_000, 1000, this.#now);
    // The lists change slowly, and every visit to Acquire asks for them.
    this.#discovery = new TtlCache(3 * 60 * 60_000, 1, this.#now);
    this.#pages = new TtlCache(3 * 60 * 60_000, 40, this.#now);
    this.#intel = new TtlCache(24 * 60 * 60_000, 500, this.#now);
  }

  async search(query: string): Promise<CatalogGame[]> {
    const term = searchTerm(query);
    if (term.length < 2) return [];
    const key = term.toLowerCase();
    const cached = this.#searches.get(key);
    if (cached) return cached;

    const words = slugWords(term);
    const slugMatch = words.map((word) => `slug ~ *"${word}"*`).join(" & ");
    const [matches, popular] = await Promise.allSettled([
      this.#query<IgdbGame[]>(
        "games",
        `search "${term}"; fields ${RANKED_FIELDS}; where version_parent = null; limit ${BEST_MATCHES};`,
      ),
      words.length === 0
        ? Promise.resolve<IgdbGame[]>([])
        : this.#query<IgdbGame[]>(
            "games",
            `fields ${RANKED_FIELDS}; where ${slugMatch} & version_parent = null; sort total_rating_count desc; limit ${POPULAR_MATCHES};`,
          ),
    ]);
    if (matches.status === "rejected" && popular.status === "rejected") throw matches.reason;
    const results = rankSearchResults(
      term,
      matches.status === "fulfilled" ? matches.value : [],
      // A slug contains "hades" in "shades" too: keep names where each word starts a word.
      popular.status === "fulfilled"
        ? popular.value.filter((game) => startsEveryWord(normalizeName(game.name), words))
        : [],
    )
      .slice(0, SEARCH_LIMIT)
      .map((game) => toCatalogGame(game, this.#now()));
    // IGDB sometimes takes many seconds to answer. Results from one query beat an error, but
    // they aren't cached, so the next search tries for the full set.
    if (matches.status === "fulfilled" && popular.status === "fulfilled") {
      this.#searches.set(key, results);
    }
    return results;
  }

  async getGame(id: string): Promise<CatalogGame | null> {
    const igdbId = parseId(id);
    if (igdbId === null) return null;
    const cached = this.#games.get(id);
    if (cached !== undefined) return cached;

    const [games, times] = await Promise.all([
      this.#query<IgdbGame[]>("games", `fields ${GAME_FIELDS}; where id = ${igdbId}; limit 1;`),
      this.#query<IgdbTimeToBeat[]>(
        "game_time_to_beats",
        `fields game_id, hastily, normally, completely; where game_id = ${igdbId}; limit 1;`,
      ),
    ]);
    const game = games[0];
    const result = game ? toCatalogGame(game, this.#now(), times[0]) : null;
    this.#games.set(id, result);
    return result;
  }

  /** Games and their play times in one request each, however many there are. */
  async getGames(ids: readonly string[]): Promise<CatalogGame[]> {
    const igdbIds = [
      ...new Set(
        ids.flatMap((id) => {
          const igdbId = parseId(id);
          return igdbId === null ? [] : [igdbId];
        }),
      ),
    ];
    if (igdbIds.length === 0) return [];
    const where = `(${igdbIds.join(",")}); limit ${igdbIds.length};`;
    const [games, times] = await Promise.all([
      this.#query<IgdbGame[]>("games", `fields ${GAME_FIELDS}; where id = ${where}`),
      this.#query<IgdbTimeToBeat[]>(
        "game_time_to_beats",
        `fields game_id, hastily, normally, completely; where game_id = ${where}`,
      ),
    ]);
    const timesByGame = new Map(times.map((time) => [time.game_id, time]));
    const now = this.#now();
    return games.map((game) => toCatalogGame(game, now, timesByGame.get(game.id)));
  }

  /**
   * Four lists and the search ideas in two requests: one multiquery for the two popularity
   * rankings and the three lists IGDB can sort itself, then one for the ranked games, which
   * the rankings only name by id.
   */
  async discover(now: Date): Promise<Omit<DiscoverDto, "source">> {
    const cached = this.#discovery.get("discover");
    if (cached) return cached;

    // More than a list holds, since some turn out not to be trackable.
    const candidates = SHELF_SIZE * 2;
    const lists = await this.#query<IgdbMultiqueryResult<IgdbGame & { game_id?: number }>[]>(
      "multiquery",
      [
        `query popularity_primitives "popular" { ${rankingQuery(PLAYING_NOW, candidates * 2, 0)} };`,
        `query popularity_primitives "visits" { ${rankingQuery(PAGE_VISITS, TRENDING_CANDIDATES, 0)} };`,
        ...SORTED_SHELVES.map(
          (shelf) => `query games "${shelf}" { ${listQuery(shelf, now, candidates, 0)} };`,
        ),
      ].join("\n"),
    );
    const list = (name: string) => lists.find((entry) => entry.name === name)?.result ?? [];
    const ids = (name: string) => list(name).flatMap((row) => (row.game_id ? [row.game_id] : []));
    const popularIds = ids("popular");
    const visitIds = ids("visits");
    const ranked = await this.#lookup([...new Set([...popularIds, ...visitIds])]);

    const shelves = DISCOVER_SHELVES.map(({ id }) => ({
      id,
      games: (id === "popular" ? inOrder(popularIds, ranked) : list(id))
        .filter(isTrackable)
        .slice(0, SHELF_SIZE)
        .map((game) => toCatalogGame(game, this.#now())),
    })).filter((shelf) => shelf.games.length > 0);
    const trending = inOrder(visitIds, ranked)
      .filter((game) => isTrackable(game) && isWellKnown(game))
      .slice(0, TRENDING_SIZE)
      .map((game) => ({ id: `igdb:${game.id}`, name: game.name }));

    const result = { shelves, trending };
    this.#discovery.set("discover", result);
    return result;
  }

  /** A page of one of the lists, in the same order as on Acquire. */
  async browse(
    shelf: DiscoverShelfId,
    page: number,
    now: Date,
  ): Promise<Omit<ShelfPageDto, "source" | "shelf">> {
    const key = `${shelf}:${page}`;
    const cached = this.#pages.get(key);
    if (cached) return cached;

    const offset = page * SHELF_PAGE_SIZE;
    let games: IgdbGame[];
    let full: boolean;
    if (shelf === "popular") {
      const ranking = await this.#query<{ game_id?: number }[]>(
        "popularity_primitives",
        rankingQuery(PLAYING_NOW, SHELF_PAGE_SIZE, offset),
      );
      const ids = ranking.flatMap((row) => (row.game_id ? [row.game_id] : []));
      games = inOrder(ids, await this.#lookup(ids));
      full = ranking.length === SHELF_PAGE_SIZE;
    } else {
      games = await this.#query<IgdbGame[]>(
        "games",
        listQuery(shelf, now, SHELF_PAGE_SIZE, offset),
      );
      full = games.length === SHELF_PAGE_SIZE;
    }

    const result = {
      games: games.filter(isTrackable).map((game) => toCatalogGame(game, this.#now())),
      hasMore: full && page < SHELF_MAX_PAGES - 1,
    };
    this.#pages.set(key, result);
    return result;
  }

  /** Listable games by id. IGDB answers in its own order, so they come back by id. */
  async #lookup(ids: readonly number[]): Promise<Map<number, IgdbGame>> {
    if (ids.length === 0) return new Map();
    const games = await this.#query<IgdbGame[]>(
      "games",
      `fields ${RANKED_FIELDS}; where id = (${ids.join(",")}) & ${LISTABLE}; limit ${ids.length};`,
    );
    return new Map(games.map((game) => [game.id, game]));
  }

  async getIntel(id: string): Promise<GameIntelDto | null> {
    const igdbId = parseId(id);
    if (igdbId === null) return null;
    const cached = this.#intel.get(id);
    if (cached !== undefined) return cached;

    const [game] = await this.#query<IgdbIntel[]>(
      "games",
      `fields ${INTEL_FIELDS}; where id = ${igdbId}; limit 1;`,
    );
    const intel = game ? toGameIntel(game) : null;
    this.#intel.set(id, intel);
    return intel;
  }

  async #query<T>(endpoint: string, body: string, attempt = 1): Promise<T> {
    const token = await this.#accessToken();
    const response = await this.#request(`${API_URL}/${endpoint}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Client-ID": this.#clientId,
        Authorization: `Bearer ${token}`,
        "Content-Type": "text/plain",
      },
      body,
    });
    // Tokens can be revoked before they expire: get a new one and try once more.
    if (response.status === 401 && attempt === 1) {
      this.#token = null;
      return this.#query<T>(endpoint, body, attempt + 1);
    }
    // IGDB allows 4 requests a second. Over that, wait a moment and try again, twice at most.
    if (response.status === 429 && attempt <= 2) {
      await this.#sleep(RATE_LIMIT_WAIT_MS * attempt);
      return this.#query<T>(endpoint, body, attempt + 1);
    }
    if (!response.ok) {
      throw new CatalogUnavailableError(`IGDB answered ${response.status} for /${endpoint}.`);
    }
    return (await response.json()) as T;
  }

  #accessToken(): Promise<string> {
    if (this.#token && this.#token.expiresAt > this.#now()) {
      return Promise.resolve(this.#token.value);
    }
    // Requests that arrive together share one token request.
    this.#tokenRequest ??= this.#requestToken().finally(() => {
      this.#tokenRequest = null;
    });
    return this.#tokenRequest;
  }

  async #requestToken(): Promise<string> {
    const response = await this.#request(TOKEN_URL, {
      method: "POST",
      // Sent in the body rather than the URL so the secret stays out of logs.
      body: new URLSearchParams({
        client_id: this.#clientId,
        client_secret: this.#clientSecret,
        grant_type: "client_credentials",
      }),
    });
    if (!response.ok) {
      throw new CatalogUnavailableError(
        `Twitch refused the IGDB token request (${response.status}).`,
      );
    }
    const token = (await response.json()) as { access_token: string; expires_in: number };
    // Renews a minute early so a token never expires mid-request.
    this.#token = {
      value: token.access_token,
      expiresAt: this.#now() + Math.max(0, token.expires_in - 60) * 1000,
    };
    return token.access_token;
  }

  async #request(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.#fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (error) {
      throw new CatalogUnavailableError("Couldn't reach IGDB.", { cause: error });
    }
  }
}

/** The IGDB id in a catalog id ("igdb:1942"), or null for another catalog's id. */
function parseId(id: string): number | null {
  const match = /^igdb:(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

/** Makes user input safe to put inside an Apicalypse string. */
export function searchTerm(query: string): string {
  return query
    .replace(/["\\;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * The words of a search as they appear in IGDB slugs, which are lowercase ASCII without
 * punctuation: "Assassin's Creed" has the slug "assassins-creed".
 */
function slugWords(term: string): string[] {
  return normalizeName(term)
    .split(" ")
    .filter((word) => /^[a-z0-9]+$/.test(word))
    .slice(0, MAX_SLUG_WORDS);
}

/**
 * Puts the games players most likely mean first. Popularity counts most, then how closely the
 * name matches, then IGDB's own order. Leaves out what can't be tracked.
 */
function rankSearchResults(
  term: string,
  matches: readonly IgdbGame[],
  popular: readonly IgdbGame[],
): IgdbGame[] {
  const query = normalizeName(term);
  const relevance = new Map(matches.map((game, index) => [game.id, 1 - index / matches.length]));
  const candidates = new Map([...matches, ...popular].map((game) => [game.id, game]));
  return [...candidates.values()]
    .filter(isTrackable)
    .map((game) => ({
      game,
      score:
        popularity(game) +
        nameMatch(normalizeName(game.name), query) +
        0.3 * (relevance.get(game.id) ?? 0),
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ game }) => game);
}

/** About 0 for a game nobody has rated, 3 for a thousand ratings and 4 for ten thousand. */
function popularity(game: IgdbGame): number {
  return Math.log10(1 + (game.total_rating_count ?? 0) + (game.hypes ?? 0));
}

/** A bonus for a name that matches the search exactly, at its start, or word for word. */
function nameMatch(name: string, query: string): number {
  if (name === query) return 1;
  if (name.startsWith(query)) return 0.5;
  return startsEveryWord(name, query.split(" ")) ? 0.25 : 0;
}

/** Whether each word starts a word of the (normalized) name: "pokemon vio" for "pokemon violet". */
function startsEveryWord(name: string, words: readonly string[]): boolean {
  const nameWords = name.split(" ");
  return words.every((word) => nameWords.some((nameWord) => nameWord.startsWith(word)));
}

/**
 * Lowercase, without accents, apostrophes or other punctuation: "Pokémon: Red" becomes
 * "pokemon red" and "Assassin's Creed" becomes "assassins creed".
 */
function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The lists IGDB can sort itself. "Popular" comes from a ranking instead. */
const SORTED_SHELVES = ["new", "upcoming", "classics"] as const;

/** The query for a page of a list IGDB can sort itself. */
function listQuery(
  shelf: (typeof SORTED_SHELVES)[number],
  now: Date,
  limit: number,
  offset: number,
): string {
  const today = Math.floor(now.getTime() / 1000);
  const where = {
    new: `first_release_date > ${today - NEW_ARRIVAL_DAYS * 86_400} & first_release_date <= ${today}`,
    upcoming: `first_release_date > ${today}`,
    classics: `total_rating_count > ${CLASSIC_MIN_RATINGS}`,
  }[shelf];
  const sort = shelf === "classics" ? "total_rating desc" : "hypes desc";
  return `fields ${RANKED_FIELDS}; where ${where} & ${LISTABLE}; sort ${sort}; limit ${limit}; offset ${offset};`;
}

/** The query for the games ranked highest by one of IGDB's popularity types. */
function rankingQuery(type: number, limit: number, offset: number): string {
  return `fields game_id; where popularity_type = ${type}; sort value desc; limit ${limit}; offset ${offset};`;
}

/** Games in a ranking's order, skipping the ones the lookup left out. */
function inOrder(ids: readonly number[], games: ReadonlyMap<number, IgdbGame>): IgdbGame[] {
  return ids.flatMap((id) => games.get(id) ?? []);
}

/** Rated or followed by enough players to be a game most players have heard of. */
function isWellKnown(game: IgdbGame): boolean {
  return Math.max(game.total_rating_count ?? 0, game.hypes ?? 0) >= TRENDING_MIN_FANS;
}

/** Seconds as hours, to one decimal place. */
const hours = (seconds: number | undefined) => (seconds ? Math.round(seconds / 360) / 10 : null);

/**
 * When the game came out, or will. IGDB's first release date is the earliest one anywhere; how
 * exact it is comes from the release it matches. A game with only "TBD" releases, or one that's
 * rumored or cancelled, is announced without a date.
 */
function releaseOf(game: IgdbGame): Pick<CatalogGame, "releaseDate" | "releasePrecision"> {
  const first = game.first_release_date;
  if (first) {
    const format = game.release_dates?.find((release) => release.date === first)?.date_format;
    return { releaseDate: isoDate(first), releasePrecision: DATE_PRECISIONS[format ?? 0] ?? "day" };
  }
  const releases = game.release_dates ?? [];
  const announced =
    (releases.length > 0 && releases.every((release) => release.date === undefined)) ||
    (game.game_status !== undefined && NEVER_RELEASED.has(game.game_status));
  return { releaseDate: null, releasePrecision: announced ? "tba" : null };
}

/**
 * A guess at whether a game never ends, from IGDB's game modes, genres and keywords:
 *
 * 1. Battle royales, MMOs and MOBAs never end.
 * 2. A game with a single-player mode ends, because that mode is almost always a campaign, even
 *    in a game with competitive multiplayer like Call of Duty 4. So does a game with no
 *    multiplayer either.
 * 3. A multiplayer-only game with a co-op campaign or a story to finish ends, like It Takes Two.
 * 4. A multiplayer-only game tagged as competitive never ends.
 * 5. Otherwise a multiplayer-only game never ends, unless it has co-op on one screen.
 *
 * IGDB lists practice against bots as a single-player mode, so step 2 gets competitive games
 * like Rocket League wrong. A short list of corrections covers the well-known ones, both ways.
 * Players can change it either way.
 */
export function isEndless(game: {
  id: number;
  modes: readonly GameMode[];
  genres: readonly string[];
  keywords: readonly number[];
  coopCampaign: boolean;
}): boolean {
  const { modes, keywords } = game;
  if (KNOWN_ENDLESS.has(game.id)) return true;
  if (KNOWN_FINITE.has(game.id)) return false;
  if (modes.includes("mmo") || modes.includes("battle-royale")) return true;
  if (game.genres.includes("MOBA")) return true;
  if (modes.includes("single") || !modes.includes("multiplayer")) return false;
  if (game.coopCampaign || keywords.some((keyword) => STORY_KEYWORDS.has(keyword))) return false;
  if (keywords.some((keyword) => COMPETITIVE_KEYWORDS.has(keyword))) return true;
  // Co-op on one screen is a campaign for two. IGDB marks most of them, but often not until
  // they're out.
  return !(modes.includes("coop") && modes.includes("split-screen"));
}

/**
 * Whether a game can't be played any more: IGDB says its servers have shut down, and it needs them
 * to play. A short list of corrections covers well-known games IGDB gets wrong, both ways.
 */
function isShutDown(game: IgdbGame, modes: readonly GameMode[], now: number): boolean {
  if (KNOWN_PLAYABLE.has(game.id)) return false;
  if (KNOWN_SHUT_DOWN.has(game.id)) return true;
  return serversGone(game, now) && needsServers(game, modes);
}

/**
 * Whether IGDB says a game's servers are gone. It says so with the game's Offline status, or with
 * Offline releases dated in the past wherever the game came out, which it sometimes does while the
 * status says delisted, as for Highguard. Wherever it came out means:
 *
 * - every platform IGDB lists, except ones it was cancelled on, like The Day Before's consoles;
 * - every region it came out in on each of them, since a game that closed in one region can still
 *   run in another. A shutdown everywhere covers them all.
 *
 * A release dated after a region's shutdown means the game came back there.
 */
function serversGone(game: IgdbGame, now: number): boolean {
  if (game.game_status === OFFLINE) return true;
  const releases = game.release_dates ?? [];
  // A shutdown that's only announced doesn't count until its day, nor a launch that's to come.
  const past = releases.filter(
    (release): release is IgdbRelease & { date: number } =>
      release.date !== undefined && release.date * 1000 <= now,
  );
  const shutdowns = past.filter((release) => release.status === RELEASE_OFFLINE);
  const launches = past.filter(
    (release) => release.status !== RELEASE_OFFLINE && release.status !== RELEASE_CANCELLED,
  );
  const platforms = (game.platforms ?? []).filter((platform) => {
    const own = releases.filter((release) => release.platform === platform.id);
    return own.length === 0 || own.some((release) => release.status !== RELEASE_CANCELLED);
  });
  return (
    platforms.length > 0 &&
    platforms.every((platform) =>
      shutdowns.some((shutdown) => shutdown.platform === platform.id),
    ) &&
    launches.every((launch) =>
      shutdowns.some(
        (shutdown) =>
          shutdown.platform === launch.platform &&
          (shutdown.release_region === WORLDWIDE ||
            shutdown.release_region === launch.release_region) &&
          shutdown.date >= launch.date,
      ),
    )
  );
}

/**
 * Whether a game needs its servers to play at all:
 *
 * 1. A game without a single-player mode does, and so does an MMO or a battle royale.
 * 2. IGDB also marks a game offline when only its multiplayer has shut down, like Uncharted 2's,
 *    so a single-player mode needs a closer look. It plays on when IGDB says the multiplayer is
 *    what died.
 * 3. A free-to-play, always-online or live-service game runs on its servers even played alone,
 *    and so does an MMO IGDB calls discontinued, or a game only on phones or the web.
 * 4. A game without online play is a single-player game: offline means only that it was delisted.
 * 5. Local multiplayer or a story means a campaign that plays without the servers.
 * 6. Before 2013, games with online play and a single-player mode almost all had a campaign. Since
 *    then, many online games call solo play on their servers a single-player mode, as Babylon's
 *    Fall did.
 */
function needsServers(game: IgdbGame, modes: readonly GameMode[]): boolean {
  if (modes.length === 0) return false;
  if (!modes.includes("single") || modes.includes("mmo") || modes.includes("battle-royale")) {
    return true;
  }
  const keywords = game.keywords ?? [];
  if (keywords.includes(DEAD_MULTIPLAYER)) return false;
  if (keywords.some((keyword) => SERVICE_KEYWORDS.has(keyword))) return true;
  const platforms = game.platforms ?? [];
  const phoneOrWeb = (platform: { id: number; name: string }) =>
    platform.id === WEB_BROWSER || platformFamily(platform.name) === "mobile";
  if (platforms.length > 0 && platforms.every(phoneOrWeb)) return true;
  if (!modes.includes("multiplayer") && !modes.includes("coop")) return false;
  const localPlay =
    modes.includes("split-screen") ||
    (game.multiplayer_modes ?? []).some(
      (mode) => mode.offlinecoop || mode.splitscreen || mode.lancoop,
    );
  if (localPlay || keywords.some((keyword) => STORY_KEYWORDS.has(keyword))) return false;
  const released = game.first_release_date;
  return released !== undefined && new Date(released * 1000).getUTCFullYear() >= SOLO_ONLINE_SINCE;
}

/** Search results don't include play times: those come with the game's own lookup. */
function toCatalogGame(game: IgdbGame, now: number, times?: IgdbTimeToBeat): CatalogGame {
  const genres = (game.genres ?? []).map((genre) => genre.name);
  const modes = (game.game_modes ?? []).flatMap((id) => GAME_MODES[id] ?? []);
  const coopCampaign = game.multiplayer_modes?.some((mode) => mode.campaigncoop) ?? false;
  return {
    id: `igdb:${game.id}`,
    source: "igdb",
    name: game.name,
    slug: game.slug ?? slugify(game.name),
    coverUrl: game.cover?.image_id ? `${IMAGE_URL}/t_cover_big/${game.cover.image_id}.jpg` : null,
    releaseYear: game.first_release_date
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    platforms: sortPlatforms(
      (game.platforms ?? []).map((platform) => ({
        id: platform.id,
        name: platform.name,
        family: platformFamily(platform.name),
      })),
    ),
    genres,
    timeToBeatHours: hours(times?.normally),
    mainStoryHours: hours(times?.hastily),
    completionistHours: hours(times?.completely),
    ...releaseOf(game),
    modes,
    endless: isEndless({
      id: game.id,
      modes,
      genres,
      keywords: game.keywords ?? [],
      coopCampaign,
    }),
    shutDown: isShutDown(game, modes, now),
  };
}
