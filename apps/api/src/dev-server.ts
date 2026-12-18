import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth, providerKeysFromEnv, signInProviders } from "./auth";
import { IgdbCatalog } from "./catalog/igdb";
import type { CatalogProvider } from "./catalog/provider";
import { SampleCatalog } from "./catalog/sample";
import { openLocalDatabase } from "./db/local";
import { ConsoleMailer } from "./email/console";

/**
 * The API on Node for local development, with PGlite instead of Neon, so there's nothing to set
 * up. Data is kept in apps/api/.data between runs.
 */

if (existsSync(".env")) process.loadEnvFile(".env");

const PORT = Number(process.env.PORT ?? 8787);
/** Point PGLITE_DIR at another folder to try something on a copy of the database. */
const DATA_DIR = process.env.PGLITE_DIR || ".data/pglite";
/** The web app's dev server, which passes /api on to this one. */
const SITE_URL = process.env.BETTER_AUTH_URL || "http://localhost:5173";
/** Before accounts, local development ran as this one player. The first user created takes it over. */
const PLAYER_BEFORE_ACCOUNTS = "local-player";

/** A random secret kept beside the local database, so sessions survive restarts with no setup. */
function localSecret(file: string): string {
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  const secret = randomBytes(32).toString("base64url");
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

mkdirSync(DATA_DIR, { recursive: true });
const { db, close } = await openLocalDatabase(DATA_DIR);

const { IGDB_CLIENT_ID, IGDB_CLIENT_SECRET } = process.env;
const catalog: CatalogProvider =
  IGDB_CLIENT_ID && IGDB_CLIENT_SECRET
    ? new IgdbCatalog({ clientId: IGDB_CLIENT_ID, clientSecret: IGDB_CLIENT_SECRET })
    : new SampleCatalog();

// Email sign-in codes are printed in this terminal instead of being sent. The bot check is off
// unless both Turnstile keys are in .env: Cloudflare's test keys work for trying it.
const { AUTH_TURNSTILE_SITE_KEY, AUTH_TURNSTILE_SECRET_KEY } = process.env;
const turnstile =
  AUTH_TURNSTILE_SITE_KEY && AUTH_TURNSTILE_SECRET_KEY
    ? { siteKey: AUTH_TURNSTILE_SITE_KEY, secretKey: AUTH_TURNSTILE_SECRET_KEY }
    : null;

const auth = createAuth({
  db,
  baseURL: SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET || localSecret(".data/auth-secret"),
  providers: providerKeysFromEnv(process.env),
  email: {
    mailer: new ConsoleMailer(".data/outbox"),
    ...(turnstile ? { turnstileSecretKey: turnstile.secretKey } : {}),
  },
  trustedOrigins: ["http://127.0.0.1:5173"],
  adoptPlayerId: PLAYER_BEFORE_ACCOUNTS,
});

const app = createApp({
  log: true,
  provide: async (c, next) => {
    c.set("db", db);
    c.set("catalog", catalog);
    c.set("turnstileSiteKey", turnstile?.siteKey ?? null);
    c.set("auth", () => auth);
    c.set("background", (task) => {
      void task.catch((error: unknown) => console.error("Background work failed:", error));
    });
    await next();
  },
});

const server = serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, ({ port }) => {
  const signIn = ["guests", "email codes (printed here)", ...signInProviders(auth)].join(", ");
  console.log(`Mission Complete API on http://127.0.0.1:${port} (catalog: ${catalog.source})`);
  console.log(`Database in ${DATA_DIR}. Sign-in for ${SITE_URL}: ${signIn}`);
});

// Closes PGlite cleanly so its files aren't left half-written.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void close().finally(() => process.exit(0));
  });
}
