# Decision log

Short records of the choices that shape the code, and why they were made. New decisions go at the end.

## 1. One repository, with the rules in a shared package

**Context.** The web app, the API and the coming Android app all need the same rules: what a debrief pays, levels, medals and validation.

**Decision.** Use a pnpm workspace with Turborepo. `packages/core` holds the rules engine, the Zod schemas and the API's response types. `apps/api` and `apps/web` depend on it.

**Consequences.** A rule changes in one place, and both sides update together. Core has no runtime dependencies except Zod, so the Expo app can use it as it is.

## 2. Hono on a single Cloudflare Worker

**Context.** The app needs an API and static hosting with a free tier and global latency, and accounts are coming.

**Decision.** Run the API with Hono on Cloudflare Workers. The same Worker serves the built web app as static assets, and only `/api/*` runs Worker code.

**Consequences.**

- The web app and the API share an origin, so there's no CORS, and session cookies will be simple.
- Workers can't keep database connections open between requests, so each request opens a Neon pool and closes it once the response is sent.

## 3. Postgres everywhere: Neon in production, PGlite locally

**Context.** The data is relational: players, games, missions, debriefs, XP and medals. Getting started should need no Docker and no accounts.

**Decision.** Use Neon Postgres with Drizzle ORM in production. Use PGlite, which is Postgres compiled to WebAssembly, for local development and tests. The same migrations run on both.

**Consequences.**

- The API tests run against real Postgres, including its locking, constraints and SQL functions, in a fresh database for each test file.
- `pnpm install && pnpm dev` is enough to run the whole app.

## 4. IGDB for game data, with a fallback

**Context.** A tracker is only useful if it knows every game, on every platform. IGDB has the best free coverage, including covers and time-to-beat. It needs keys from a Twitch developer account.

**Decision.**

- Use IGDB through a small client. It caches the access token (with one shared request for it) and caches search results (10 minutes) and games (1 hour) in memory.
- When a game is first tracked, save a copy of it in Postgres. Refresh the copy after a week.
- Without keys, use a built-in sample catalog of 40 games, with the same platform ids as IGDB.

**Consequences.**

- Missions keep working if IGDB is down, because they use the saved copy.
- Anyone can run the project without signing up for anything.
- Every catalog sits behind one `CatalogProvider` interface, so more sources can be added.

## 5. XP as a ledger

**Context.** Rewards must never be paid twice, for example by a double tap or two tabs, and removing a game should take back its XP.

**Decision.**

- Every award is a row in `xp_events`, linked to its mission, with a cached total in `players.xp`.
- Each change runs in one transaction that starts by locking the player's row (`SELECT ... FOR UPDATE`).
- "Paid once" rules check the ledger.

**Consequences.**

- A player's changes run one at a time, which is fine at one player's pace.
- The ledger is the source of truth: deleting a mission cascades to its events, and the total is recomputed from what's left.

## 6. The server decides rewards, and the client previews them

**Context.** Showing what a debrief will pay before it's filed makes updating feel like a choice, not a chore. Letting the client decide rewards would be easy to cheat.

**Decision.** The API runs the rules engine and returns exactly what was paid, plus the level before and after, medals and the next objectives. The web app runs the same functions on the draft for its preview.

**Consequences.** The preview always matches the result, except where only the server knows the state, such as medals. The form says medals are checked when you file.

## 7. Plain contracts instead of Hono RPC

**Context.** Hono can infer client types from the server's routes. That ties every client to the API's source and its dependencies.

**Decision.** Define request schemas and response types in `packages/core`. The web app calls the API with a small `fetch` wrapper typed with those contracts.

**Consequences.** The Android app and any future client use the same contracts without importing server code. Routes and contracts are kept in step by the type checker on the API side, and by the API tests.

## 8. Days are the player's days

**Context.** "Once per day" and "Saturday and Sunday" depend on where the player is.

**Decision.** The web app sends its IANA time zone in an `X-Timezone` header. The API validates it, falls back to UTC, and works out local calendar days with `Intl`.

**Consequences.** A debrief at 11pm and another at 1am count as two days for the player, wherever they are. The tests cover Asia/Kolkata against UTC.

## 9. Accounts come next, separately

**Context.** Accounts need their own careful design: sessions, sign-in methods, and moving a guest's data to an account.

**Decision.** Keep the API's player resolution behind a single `player` variable.

- The local dev server uses one built-in player.
- The tests choose the player per request.
- The hosted Worker has no player yet, so player routes answer 401 and the web app shows that sign-in is on its way.

**Consequences.** The game can be built and tested end to end now. Adding accounts changes how `player` is set, and none of the routes or services.
