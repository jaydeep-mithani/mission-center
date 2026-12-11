import type { CatalogGame } from "@mission-complete/core";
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

/** The sample catalog, plus play times for a few games so the long-haul bonus can be tested. */
export class TestCatalog implements CatalogProvider {
  readonly source = "sample";
  readonly #sample = new SampleCatalog();
  readonly #timeToBeat = new Map<string, number>([["sample:2", 55]]);

  search(query: string): Promise<CatalogGame[]> {
    return this.#sample.search(query);
  }

  async getGame(id: string): Promise<CatalogGame | null> {
    const game = await this.#sample.getGame(id);
    return game && { ...game, timeToBeatHours: this.#timeToBeat.get(id) ?? null };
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
