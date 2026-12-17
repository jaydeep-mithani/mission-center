import type {
  CatalogGame,
  DiscoverDto,
  DiscoverShelfId,
  GameIntelDto,
  ShelfPageDto,
} from "@mission-complete/core";
import { createApp } from "../src/app";
import { createAuth, type ProviderKeysByName } from "../src/auth";
import type { CatalogProvider } from "../src/catalog/provider";
import { SampleCatalog } from "../src/catalog/sample";
import { openLocalDatabase } from "../src/db/local";

/** Where the tests pretend the site is. */
export const SITE = "http://localhost:5173";

export interface Response<T> {
  status: number;
  body: T;
  headers: Headers;
}

export type Caller = <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
) => Promise<Response<T>>;

/** A browser's cookies: sent with each request, and updated from each response. */
class CookieJar {
  readonly #cookies = new Map<string, string>();

  get header(): string {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  get(name: string): string | undefined {
    return this.#cookies.get(name);
  }

  keep(headers: Headers): void {
    for (const cookie of headers.getSetCookie()) {
      const [pair = "", ...attributes] = cookie.split(";");
      const split = pair.indexOf("=");
      const name = pair.slice(0, split).trim();
      const value = pair.slice(split + 1).trim();
      const expired = attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute));
      if (expired || value === "") this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
  }
}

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

export interface TestApiOptions {
  /** Sign-in providers to offer, with made-up keys. */
  providers?: ProviderKeysByName;
  /** As in local development: the player from before accounts, for the first user to take over. */
  adoptPlayerId?: string;
}

/** Someone using the app in their own browser, with their own cookies. */
export interface TestPlayer {
  /** Their user id, which is also their player id. */
  id: string;
  call: Caller;
  cookies: CookieJar;
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * The real app on an in-memory Postgres, with real sign-in. Each test gets its own guest,
 * picked with `as(label)`, so tests can share one database without seeing each other's data.
 */
export async function createTestApi({ providers = {}, adoptPlayerId }: TestApiOptions = {}) {
  const { db, close } = await openLocalDatabase();
  let now = new Date("2026-12-09T12:00:00Z");
  const catalog = new TestCatalog();
  const auth = createAuth({
    db,
    baseURL: SITE,
    secret: "a-test-secret-long-enough-for-better-auth",
    providers,
    ...(adoptPlayerId ? { adoptPlayerId } : {}),
  });

  const app = createApp({
    clock: () => now,
    provide: async (c, next) => {
      c.set("db", db);
      c.set("catalog", catalog);
      c.set("auth", () => auth);
      await next();
    },
  });

  /** Calls the API as a page on the site would, keeping cookies in `jar` when there is one. */
  const caller =
    (jar: CookieJar | null, headers: Record<string, string> = {}): Caller =>
    async <T>(method: string, path: string, body?: unknown) => {
      const sent: Record<string, string> = { Origin: SITE, ...headers };
      if (jar?.header) sent.Cookie = jar.header;
      const init: RequestInit = { method, headers: sent };
      if (body !== undefined) {
        init.body = typeof body === "string" ? body : JSON.stringify(body);
        sent["Content-Type"] = "application/json";
      }
      const response = await app.request(path, init);
      jar?.keep(response.headers);
      const text = await response.text();
      return { status: response.status, body: parseBody(text) as T, headers: response.headers };
    };

  /** A browser that hasn't signed in yet. */
  function newBrowser(): Omit<TestPlayer, "id"> {
    const cookies = new CookieJar();
    return { cookies, call: caller(cookies) };
  }

  /** Starts a new guest, as the web app's "Continue as guest" button does. */
  async function newGuest(): Promise<TestPlayer> {
    const browser = newBrowser();
    const response = await browser.call<{ user: { id: string } }>(
      "POST",
      "/api/auth/sign-in/anonymous",
    );
    if (response.status !== 200) throw new Error(`Guest sign-in failed with ${response.status}`);
    return { id: response.body.user.id, ...browser };
  }

  const guests = new Map<string, Promise<TestPlayer>>();

  return {
    db,
    catalog,
    close,
    newBrowser,
    newGuest,
    /** Calls the API as the guest called `label`, who starts on first use, optionally from a time zone. */
    as(label: string, timeZone?: string): Caller {
      return async <T>(method: string, path: string, body?: unknown) => {
        let guest = guests.get(label);
        if (!guest) {
          guest = newGuest();
          guests.set(label, guest);
        }
        const { cookies } = await guest;
        const headers: Record<string, string> = timeZone ? { "X-Timezone": timeZone } : {};
        return caller(cookies, headers)<T>(method, path, body);
      };
    },
    /** Calls the API with no session. */
    anonymous: caller(null),
    setNow(instant: string) {
      now = new Date(instant);
    },
  };
}

export type TestApi = Awaited<ReturnType<typeof createTestApi>>;
