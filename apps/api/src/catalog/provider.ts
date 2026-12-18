import {
  PLATFORM_FAMILIES,
  type CatalogGame,
  type CatalogPlatform,
  type CatalogSource,
  type DiscoverDto,
  type DiscoverShelfId,
  type GameIntelDto,
  type ShelfPageDto,
} from "@mission-complete/core";

/** Where game data comes from: IGDB in production, a built-in sample when there are no keys. */
export interface CatalogProvider {
  readonly source: CatalogSource;
  search(query: string): Promise<CatalogGame[]>;
  /** Looks a game up by its catalog id ("igdb:1942"). Null when the catalog doesn't have it. */
  getGame(id: string): Promise<CatalogGame | null>;
  /**
   * Looks up to 500 games at once, to refresh the copies saved with players' missions. Leaves out
   * games the catalog doesn't have.
   */
  getGames(ids: readonly string[]): Promise<CatalogGame[]>;
  /**
   * Games to browse before searching: popular, new, upcoming and all-time greats, plus games
   * to suggest as searches.
   */
  discover(now: Date): Promise<Omit<DiscoverDto, "source">>;
  /** A page of one of those lists, for the list's own page. Pages count from 0. */
  browse(
    shelf: DiscoverShelfId,
    page: number,
    now: Date,
  ): Promise<Omit<ShelfPageDto, "source" | "shelf">>;
  /** Trivia about a game. Null when the catalog has none. */
  getIntel(id: string): Promise<GameIntelDto | null>;
}

/** The catalog couldn't be reached or refused the request. The API answers 503. */
export class CatalogUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "CatalogUnavailableError";
  }
}

/** IGDB's id for PC (Microsoft Windows). It leads the PC family, ahead of Linux and Mac. */
const WINDOWS_PLATFORM_ID = 6;

/**
 * Orders platforms by family (PC, PlayStation, Xbox, Nintendo, mobile, other), then by name,
 * with Windows first among the PC platforms.
 */
export function sortPlatforms(platforms: CatalogPlatform[]): CatalogPlatform[] {
  const rank = (platform: CatalogPlatform) =>
    PLATFORM_FAMILIES.indexOf(platform.family) * 2 + (platform.id === WINDOWS_PLATFORM_ID ? 0 : 1);
  return [...platforms].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Seconds since 1970, as IGDB sends dates, to a "YYYY-MM-DD" date. */
export function isoDate(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** A small in-memory cache with an expiry, to spare the catalog's rate limit. */
export class TtlCache<V> {
  readonly #entries = new Map<string, { value: V; expiresAt: number }>();
  readonly #ttlMs: number;
  readonly #maxEntries: number;
  readonly #now: () => number;

  constructor(ttlMs: number, maxEntries = 500, now: () => number = Date.now) {
    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
    this.#now = now;
  }

  get(key: string): V | undefined {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.#now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, { value, expiresAt: this.#now() + this.#ttlMs });
    // Maps keep insertion order, so the first key is the oldest.
    if (this.#entries.size > this.#maxEntries) {
      const oldest = this.#entries.keys().next().value;
      if (oldest !== undefined) this.#entries.delete(oldest);
    }
  }
}
