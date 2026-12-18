import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { z } from "zod";
import { createApp } from "./app";
import { createAuth, providerKeysFromEnv, type Auth } from "./auth";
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
  /** Signs session cookies. */
  BETTER_AUTH_SECRET: z
    .string()
    .min(
      32,
      "BETTER_AUTH_SECRET needs 32 characters or more. Make one with `openssl rand -base64 32`.",
    ),
  /** The site's address, which sign-in providers send players back to. */
  BETTER_AUTH_URL: z.url(
    "BETTER_AUTH_URL must be the site's address, such as https://example.com.",
  ),
  // Game data. Without both, search covers the built-in sample.
  IGDB_CLIENT_ID: z.string().optional(),
  IGDB_CLIENT_SECRET: z.string().optional(),
  // Each sign-in provider is offered when both of its keys are set.
  AUTH_GOOGLE_CLIENT_ID: z.string().optional(),
  AUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),
  AUTH_DISCORD_CLIENT_ID: z.string().optional(),
  AUTH_DISCORD_CLIENT_SECRET: z.string().optional(),
  AUTH_TWITCH_CLIENT_ID: z.string().optional(),
  AUTH_TWITCH_CLIENT_SECRET: z.string().optional(),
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
    // closed once the response is on its way and any work left running after it is done.
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const db = drizzle({ client: pool, schema, casing: "snake_case" });
    let auth: Auth | undefined;
    c.set("db", db);
    c.set("catalog", catalogFor(env));
    c.set("auth", () => {
      auth ??= createAuth({
        db,
        baseURL: env.BETTER_AUTH_URL,
        secret: env.BETTER_AUTH_SECRET,
        providers: providerKeysFromEnv(env),
        rateLimit: { ipHeader: "cf-connecting-ip" },
      });
      return auth;
    });
    // Work that carries on after the response, like refreshing saved games, uses the same pool.
    const background: Promise<unknown>[] = [];
    c.set("background", (task) => {
      background.push(
        task.catch((error: unknown) => console.error("Background work failed:", error)),
      );
    });
    try {
      await next();
    } finally {
      c.executionCtx.waitUntil(Promise.all(background).then(() => pool.end()));
    }
  },
});
