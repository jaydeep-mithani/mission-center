import { platformFamily, type CatalogGame } from "@mission-complete/core";
import {
  CatalogUnavailableError,
  TtlCache,
  slugify,
  sortPlatforms,
  type CatalogProvider,
} from "./provider";

/**
 * IGDB (https://api-docs.igdb.com), the catalog behind Mission Complete. It needs a Twitch app's
 * client id and secret, which are swapped for an app access token. IGDB allows 4 requests a second,
 * so searches and games are cached.
 */

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const API_URL = "https://api.igdb.com/v4";
const COVER_URL = "https://images.igdb.com/igdb/image/upload/t_cover_big";
const REQUEST_TIMEOUT_MS = 8_000;
const SEARCH_LIMIT = 20;

const GAME_FIELDS = [
  "name",
  "slug",
  "first_release_date",
  "cover.image_id",
  "platforms.name",
  "genres.name",
  "game_type.type",
].join(", ");

/** Game types that aren't games of their own, kept out of search results. */
const EXCLUDED_GAME_TYPES = new Set([
  "dlc",
  "dlc addon",
  "addon",
  "expansion",
  "bundle",
  "mod",
  "episode",
  "season",
  "pack",
  "update",
  "fork",
]);

interface IgdbGame {
  id: number;
  name: string;
  slug?: string;
  first_release_date?: number;
  cover?: { image_id?: string };
  platforms?: { id: number; name: string }[];
  genres?: { name: string }[];
  game_type?: { type?: string };
}

interface IgdbTimeToBeat {
  game_id: number;
  /** Seconds to finish the main game at a normal pace. */
  normally?: number;
}

export interface IgdbOptions {
  clientId: string;
  clientSecret: string;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  now?: () => number;
}

export class IgdbCatalog implements CatalogProvider {
  readonly source = "igdb";

  readonly #clientId: string;
  readonly #clientSecret: string;
  readonly #fetch: (input: string, init?: RequestInit) => Promise<Response>;
  readonly #now: () => number;
  readonly #searches: TtlCache<CatalogGame[]>;
  readonly #games: TtlCache<CatalogGame | null>;
  #token: { value: string; expiresAt: number } | null = null;
  #tokenRequest: Promise<string> | null = null;

  constructor(options: IgdbOptions) {
    this.#clientId = options.clientId;
    this.#clientSecret = options.clientSecret;
    // Wrapped so the global fetch is never called with a foreign `this`, which Workers reject.
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#now = options.now ?? Date.now;
    this.#searches = new TtlCache(10 * 60_000, 500, this.#now);
    this.#games = new TtlCache(60 * 60_000, 1000, this.#now);
  }

  async search(query: string): Promise<CatalogGame[]> {
    const term = searchTerm(query);
    if (term.length < 2) return [];
    const key = term.toLowerCase();
    const cached = this.#searches.get(key);
    if (cached) return cached;

    // Asks for extra results because DLC and bundles are filtered out afterwards.
    const games = await this.#query<IgdbGame[]>(
      "games",
      `search "${term}"; fields ${GAME_FIELDS}; where version_parent = null; limit ${SEARCH_LIMIT * 2};`,
    );
    const results = games
      .filter(isTrackable)
      .slice(0, SEARCH_LIMIT)
      .map((game) => toCatalogGame(game, null));
    this.#searches.set(key, results);
    return results;
  }

  async getGame(id: string): Promise<CatalogGame | null> {
    const match = /^igdb:(\d+)$/.exec(id);
    if (!match) return null;
    const cached = this.#games.get(id);
    if (cached !== undefined) return cached;

    const igdbId = Number(match[1]);
    const [games, times] = await Promise.all([
      this.#query<IgdbGame[]>("games", `fields ${GAME_FIELDS}; where id = ${igdbId}; limit 1;`),
      this.#query<IgdbTimeToBeat[]>(
        "game_time_to_beats",
        `fields game_id, normally; where game_id = ${igdbId}; limit 1;`,
      ),
    ]);
    const game = games[0];
    const result = game ? toCatalogGame(game, times[0]?.normally ?? null) : null;
    this.#games.set(id, result);
    return result;
  }

  async #query<T>(endpoint: string, body: string, isRetry = false): Promise<T> {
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
    if (response.status === 401 && !isRetry) {
      this.#token = null;
      return this.#query<T>(endpoint, body, true);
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

/** Makes user input safe to put inside an Apicalypse string. */
export function searchTerm(query: string): string {
  return query
    .replace(/["\\;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function isTrackable(game: IgdbGame): boolean {
  const type = game.game_type?.type?.toLowerCase().replace(/[_-]+/g, " ").trim();
  return !type || !EXCLUDED_GAME_TYPES.has(type);
}

function toCatalogGame(game: IgdbGame, timeToBeatSeconds: number | null): CatalogGame {
  return {
    id: `igdb:${game.id}`,
    source: "igdb",
    name: game.name,
    slug: game.slug ?? slugify(game.name),
    coverUrl: game.cover?.image_id ? `${COVER_URL}/${game.cover.image_id}.jpg` : null,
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
    genres: (game.genres ?? []).map((genre) => genre.name),
    // Hours, to one decimal place.
    timeToBeatHours: timeToBeatSeconds ? Math.round(timeToBeatSeconds / 360) / 10 : null,
  };
}
