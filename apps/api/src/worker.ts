import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { z } from "zod";
import { createApp } from "./app";
import { IgdbCatalog } from "./catalog/igdb";
import type { CatalogProvider } from "./catalog/provider";
import { SampleCatalog } from "./catalog/sample";
import * as schema from "./db/schema";

/** The Cloudflare Worker. Cloudflare serves the web app's files; only /api/* reaches this code. */

const envSchema = z.object({
  /** Neon's pooled connection string. */
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL isn't set. Add it with `wrangler secret put DATABASE_URL`."),
  IGDB_CLIENT_ID: z.string().optional(),
  IGDB_CLIENT_SECRET: z.string().optional(),
});
type WorkerEnv = z.infer<typeof envSchema>;

// Kept for the life of the isolate, so the IGDB token and caches are shared between requests.
let catalog: CatalogProvider | undefined;

function catalogFor(env: WorkerEnv): CatalogProvider {
  catalog ??=
    env.IGDB_CLIENT_ID && env.IGDB_CLIENT_SECRET
      ? new IgdbCatalog({ clientId: env.IGDB_CLIENT_ID, clientSecret: env.IGDB_CLIENT_SECRET })
      : new SampleCatalog();
  return catalog;
}

export default createApp({
  provide: async (c, next) => {
    const env = envSchema.parse(c.env);
    // Workers can't keep connections open between requests, so each request gets its own pool,
    // closed once the response is on its way.
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    c.set("db", drizzle({ client: pool, schema, casing: "snake_case" }));
    c.set("catalog", catalogFor(env));
    // Sign-in arrives in the next release. Until then the deployed API has no players.
    c.set("player", null);
    try {
      await next();
    } finally {
      c.executionCtx.waitUntil(pool.end());
    }
  },
});
