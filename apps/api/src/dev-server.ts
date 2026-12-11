import { existsSync, mkdirSync } from "node:fs";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { IgdbCatalog } from "./catalog/igdb";
import type { CatalogProvider } from "./catalog/provider";
import { SampleCatalog } from "./catalog/sample";
import type { Player } from "./context";
import { openLocalDatabase } from "./db/local";

/**
 * The API on Node for local development, with PGlite instead of Neon, so there's nothing to set
 * up. Data is kept in apps/api/.data between runs.
 */

if (existsSync(".env")) process.loadEnvFile(".env");

const PORT = Number(process.env.PORT ?? 8787);
const DATA_DIR = ".data/pglite";
/** Local development has a single player until sign-in arrives. */
const LOCAL_PLAYER: Player = { id: "local-player", callsign: "Player One" };

mkdirSync(DATA_DIR, { recursive: true });
const { db, close } = await openLocalDatabase(DATA_DIR);

const { IGDB_CLIENT_ID, IGDB_CLIENT_SECRET } = process.env;
const catalog: CatalogProvider =
  IGDB_CLIENT_ID && IGDB_CLIENT_SECRET
    ? new IgdbCatalog({ clientId: IGDB_CLIENT_ID, clientSecret: IGDB_CLIENT_SECRET })
    : new SampleCatalog();

const app = createApp({
  log: true,
  provide: async (c, next) => {
    c.set("db", db);
    c.set("catalog", catalog);
    c.set("player", LOCAL_PLAYER);
    await next();
  },
});

const server = serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, ({ port }) => {
  console.log(`Mission Complete API on http://127.0.0.1:${port} (catalog: ${catalog.source})`);
});

// Closes PGlite cleanly so its files aren't left half-written.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void close().finally(() => process.exit(0));
  });
}
