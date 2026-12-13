import type {
  CatalogGame,
  DiscoverDto,
  DiscoverShelfId,
  GameIntelDto,
  ShelfPageDto,
} from "@mission-complete/core";
import { createApp } from "../src/app";
import type { CatalogProvider } from "../src/catalog/provider";
import { SampleCatalog } from "../src/catalog/sample";
import { openLocalDatabase } from "../src/db/local";

export interface Response<T> {
  status: number;
  body: T;
}

export type Caller = <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
) => Promise<Response<T>>;

type PlayTimes = Pick<CatalogGame, "timeToBeatHours" | "mainStoryHours" | "completionistHours">;

/** A game that isn't out yet: due in 2028, known only to the year. */
const UPCOMING_GAME: CatalogGame = {
  id: "sample:900",
  source: "sample",
  name: "Untitled Sequel",
  slug: "untitled-sequel",
  coverUrl: null,
  releaseYear: 2028,
  platforms: [{ id: 6, name: "PC (Microsoft Windows)", family: "pc" }],
  genres: ["Adventure"],
  timeToBeatHours: null,
  mainStoryHours: null,
  completionistHours: null,
  releaseDate: "2028-12-31",
  releasePrecision: "year",
  modes: ["multiplayer", "coop"],
  endless: false,
};

/** Upcoming games, by id. The second one's date moves in a test. */
const UPCOMING_GAMES = new Map<string, CatalogGame>([
  [UPCOMING_GAME.id, UPCOMING_GAME],
  [
    "sample:901",
    {
      ...UPCOMING_GAME,
      id: "sample:901",
      name: "Shadow Drop",
      slug: "shadow-drop",
      releaseYear: 2027,
      releaseDate: "2027-03-31",
      releasePrecision: "month",
    },
  ],
]);

type Release = Pick<CatalogGame, "releaseDate" | "releasePrecision">;

/**
 * The sample catalog, plus play times for Elden Ring (sample:2), so the long-haul bonus and the
 * finish threshold can be tested, and games that aren't out yet (sample:900 and sample:901).
 * Elden Ring's main story is a quarter of a 100% run.
 */
export class TestCatalog implements CatalogProvider {
  readonly source = "sample";
  readonly #sample = new SampleCatalog();
  readonly #playTimes = new Map<string, PlayTimes>([
    ["sample:2", { timeToBeatHours: 55, mainStoryHours: 44, completionistHours: 176 }],
  ]);

  readonly #releases = new Map<string, Release>();

  /** Moves a game's release date, as happens while a game is upcoming. */
  setRelease(id: string, release: Release): void {
    this.#releases.set(id, release);
  }

  search(query: string): Promise<CatalogGame[]> {
    return this.#sample.search(query);
  }

  async getGame(id: string): Promise<CatalogGame | null> {
    const game = UPCOMING_GAMES.get(id) ?? (await this.#sample.getGame(id));
    return game && { ...game, ...this.#playTimes.get(id), ...this.#releases.get(id) };
  }

  discover(): Promise<Omit<DiscoverDto, "source">> {
    return this.#sample.discover();
  }

  browse(shelf: DiscoverShelfId, page: number): Promise<Omit<ShelfPageDto, "source" | "shelf">> {
    return this.#sample.browse(shelf, page);
  }

  getIntel(): Promise<GameIntelDto | null> {
    return this.#sample.getIntel();
  }
}

/**
 * The real app on an in-memory Postgres. Each test acts as its own player, picked with
 * `as(playerId)`, so tests can share one database without seeing each other's data.
 */
export async function createTestApi() {
  const { db, close } = await openLocalDatabase();
  let now = new Date("2026-12-09T12:00:00Z");
  const catalog = new TestCatalog();

  const app = createApp({
    clock: () => now,
    provide: async (c, next) => {
      const playerId = c.req.header("x-test-player");
      c.set("db", db);
      c.set("catalog", catalog);
      c.set("player", playerId ? { id: playerId, callsign: `Pilot ${playerId}` } : null);
      await next();
    },
  });

  const caller =
    (headers: Record<string, string>): Caller =>
    async <T>(method: string, path: string, body?: unknown) => {
      const init: RequestInit = { method, headers: { ...headers } };
      if (body !== undefined) {
        init.body = typeof body === "string" ? body : JSON.stringify(body);
        init.headers = { ...headers, "Content-Type": "application/json" };
      }
      const response = await app.request(path, init);
      return { status: response.status, body: (await response.json()) as T };
    };

  return {
    db,
    catalog,
    close,
    /** Calls the API as a player, optionally from a time zone. */
    as: (playerId: string, timeZone?: string) =>
      caller({ "x-test-player": playerId, ...(timeZone ? { "X-Timezone": timeZone } : {}) }),
    anonymous: caller({}),
    setNow(instant: string) {
      now = new Date(instant);
    },
  };
}

export type TestApi = Awaited<ReturnType<typeof createTestApi>>;
