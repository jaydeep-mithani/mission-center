# Decision log

Short records of the choices that shape the code, and why they were made. New decisions go at the end.

## 1. One repository, with the rules in a shared package

**Context.** The web app, the API and the coming Android app all need the same rules: what a debrief pays, levels, achievements and validation.

**Decision.** Use a pnpm workspace with Turborepo. `packages/core` holds the rules engine, the Zod schemas and the API's response types. `apps/api` and `apps/web` depend on it.

**Consequences.** A rule changes in one place, and both sides update together. Core has no runtime dependencies except Zod, so the Expo app can use it as it is.

## 2. Hono on a single Cloudflare Worker

**Context.** The app needs an API and static hosting with a free tier and global latency, and accounts are coming.

**Decision.** Run the API with Hono on Cloudflare Workers. The same Worker serves the built web app as static assets, and only `/api/*` runs Worker code.

**Consequences.**

- The web app and the API share an origin, so there's no CORS, and session cookies will be simple.
- Workers can't keep database connections open between requests, so each request opens a Neon pool and closes it once the response is sent.

## 3. Postgres everywhere: Neon in production, PGlite locally

**Context.** The data is relational: players, games, missions, debriefs, XP and achievements. Getting started should need no Docker and no accounts.

**Decision.** Use Neon Postgres with Drizzle ORM in production. Use PGlite, which is Postgres compiled to WebAssembly, for local development and tests. The same migrations run on both.

**Consequences.**

- The API tests run against real Postgres, including its locking, constraints and SQL functions, in a fresh database for each test file.
- `pnpm install && pnpm dev` is enough to run the whole app.

## 4. IGDB for game data, with a fallback

**Context.** A tracker is only useful if it knows every game, on every platform. IGDB has the best free coverage, including covers and time-to-beat. It needs keys from a Twitch developer account.

**Decision.**

- Use IGDB through a small client. It caches the access token (with one shared request for it) and caches search results (10 minutes) and games (1 hour) in memory.
- Search with two queries, and rank the results in the client. IGDB's own search only matches whole words, so "pokemon vio" found nothing, and it orders matches by name alone, so "zelda" listed fan games and Game & Watch titles ahead of Breath of the Wild. Each search asks for IGDB's 50 best matches, and for the 100 most-rated games whose slug contains every word typed, which finds half-typed words in any order. The client keeps the slug matches where every word typed starts a word of the name, so "hades" doesn't bring up "Shades". It ranks everything by number of ratings, then how closely the name matches, then IGDB's order, and leaves out results with no platform, because every mission is on one.
- Look up a game's play times when it's tracked: the main story, a normal run, and 100%. They set the long-haul bonus and the least progress a finished game shows.
- When a game is first tracked, save a copy of it in Postgres. Refresh the copy after a week.
- Without keys, use a built-in sample catalog of 40 games, with the same platform ids as IGDB.

**Consequences.**

- Missions keep working if IGDB is down, because they use the saved copy.
- Anyone can run the project without signing up for anything.
- Every catalog sits behind one `CatalogProvider` interface, so more sources can be added.
- A search costs two IGDB requests, against a limit of 4 a second. Searches are cached, a request over the limit waits and tries again, and if one of the two requests fails, the other's results are shown.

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

**Decision.** The API runs the rules engine and returns exactly what was paid, plus the level before and after, achievements and the next achievements to aim for. The web app runs the same functions on the draft for its preview.

**Consequences.** The preview always matches the result, except where only the server knows the state, such as achievements. The form says achievements are checked when you file.

## 7. Plain contracts instead of Hono RPC

**Context.** Hono can infer client types from the server's routes. That ties every client to the API's source and its dependencies.

**Decision.** Define request schemas and response types in `packages/core`. The web app calls the API with a small `fetch` wrapper typed with those contracts. The schemas are a separate entry, `@mission-complete/core/schemas`, that only the API imports. Clients get the request and response types from the main entry.

**Consequences.** The Android app and any future client use the same contracts without importing server code. Routes and contracts are kept in step by the type checker on the API side, and by the API tests. Clients don't download Zod, which was about a third of the web app's main script (81 KB of 246 KB before compression).

## 8. Days are the player's days

**Context.** "Once per day" and "Saturday and Sunday" depend on where the player is.

**Decision.** The web app sends its IANA time zone in an `X-Timezone` header. The API validates it, falls back to UTC, and works out local calendar days with `Intl`.

**Consequences.** A debrief at 11pm and another at 1am count as two days for the player, wherever they are. The tests cover Asia/Kolkata against UTC.

## 9. Guests first, then sign-in with Better Auth

**Context.** Visitors should be able to use the app before signing up, then keep their progress on every device. That needs sessions, sign-in with several providers, and a way to move a guest's progress to an account. Getting sessions and OAuth right by hand is risky, and hosted services cost money and keep the users.

**Decision.**

- Better Auth runs inside the Worker, with its tables in the same Postgres through Drizzle. Every route still reads the player from one `player` variable, now set from the session.
- Guests are Better Auth's anonymous users: a real user and session, with no sign-in. A player's id is their user's id, and deleting the user deletes the player and everything they logged.
- Sign-in is Google, Discord and Twitch, each offered when its keys are set. No passwords, so there are no password resets or emails to send.
- A guest who signs in keeps their progress: the anonymous plugin's link hook moves it to the account. If the account already has progress, it keeps its own and the guest's is dropped. Merging two histories would pay XP and achievements twice.
- Every request checks its session in the database: Better Auth's cookie cache stays off. Signing out or deleting an account then takes effect at once, on every device.
- Sessions last a year from the last visit, not Better Auth's default week. A guest has no other way back to their progress, and people leave a game tracker alone for longer than a week.
- On the Worker, sign-in is rate limited in Postgres, by the visitor's `cf-connecting-ip`, since a Worker's memory doesn't outlast a request. OAuth tokens are encrypted at rest; the app has no use for them after sign-in.
- Locally, the migration turns the player from before accounts into a guest, and the dev server gives it to the first user created.

**Consequences.**

- Visitors can start at once. Adding a game from Acquire starts a guest without asking.
- Every guest is a row in `users`. Guests who never come back will need cleaning up. It's safe once their session has expired, because nobody can get back to them.
- Accounts keep names and email addresses, so a public launch needs a privacy policy page.

## 10. Endless games follow the catalog unless the player says otherwise

**Context.** Games like Fortnite and Valorant have no ending, so finishing them and taking them to 100% make no sense. IGDB has no "endless" flag, only game modes, so the app has to guess, and the guess can be wrong. It first called It Takes Another Two endless, because the sequel's co-op campaign wasn't in IGDB yet.

**Decision.**

- The catalog guesses from game modes, genres and IGDB keywords, and saves the guess with its copy of the game. A single-player mode counts as a campaign, so keywords only decide multiplayer-only games. Keywords first decided games with a single-player mode too, but on those they mostly describe the multiplayer: "matchmaking" made Assassin's Creed IV Black Flag endless, and "e-sports" did the same for Call of Duty 4. A short list of corrections covers well-known games the guess gets wrong, both ways: Counter-Strike 2, which IGDB lists with single player and a co-op campaign, and Rocket League, whose single player is bot matches.
- A mission stores the player's own choice only when they make one. Otherwise its `endless` column is null, and it follows the game.
- Endless missions pay service ribbons for hours, counted from the most hours ever logged.

**Consequences.** A better guess, or a catalog fix, reaches every mission that never overrode it. A player's choice always wins. The rules engine and the API use the same effective value, `mission.endless ?? game.endless`.

## 11. Release dates gate statuses on the server

**Context.** A player marked a game due in 2028 as finished. Release dates also move, and IGDB often knows only the year.

**Decision.**

- Save the release date with its precision: day, month, quarter, year or to be announced.
- A date known only to a month, quarter or year counts from its end, so a game "due 2027" isn't out until the end of 2027.
- Before the release, the API allows only Target and Briefed, which reads as a pre-order.
- Refresh the saved copy of an unreleased game once it's a day old instead of a week, including before checking a status change, so a game that just came out isn't refused for long.

**Consequences.** Missions can't be finished before a game exists. A moved date or a shadow drop takes effect within a day of IGDB having it.

## 12. Charts in plain HTML, worked out in the browser

**Context.** The service record needed charts: playtime, the collection, the last 12 weeks. A chart library would add a lot of code for a few bar charts.

**Decision.**

- Draw the charts with HTML and CSS: bars, columns, tooltips and a table view for each.
- Work out the numbers in the web app from the missions it already loads. Only the weekly XP comes from the API, as part of the profile, because it needs the XP ledger.
- Use one colour for every chart, so no chart depends on telling colours apart.

**Consequences.** No new dependencies, and the charts follow the app's theme. The Android app will need its own charts, but the numbers come from plain functions that are easy to move to `packages/core`.

## 13. Lists and search ideas from IGDB's popularity rankings

**Context.** Acquire needed lists to browse, each with a page of its own, and search ideas that change with what players care about. IGDB ranks games by page visits, by how many people are playing them, and more. The visits ranking is noisy: obscure games and adult games often lead it.

**Decision.**

- "Popular right now" follows IGDB's Playing ranking. Search ideas follow page visits, but only games with at least 100 ratings or 100 people waiting for them, and only the top five.
- Games with IGDB's Erotic theme are left out of every list.
- One multiquery and one lookup build the carousels and the search ideas, cached for three hours. A list's own page loads 24 games at a time, up to 10 pages, each cached the same way.
- The sample catalog has no rankings, so the app falls back to a few fixed search ideas.

**Consequences.** Acquire stays current for a handful of IGDB requests every three hours. The lists stop at 240 games, which is far more than anyone browses.

## 14. The API runs beside the database

**Context.** Players can be anywhere. A Worker normally runs in the Cloudflare location nearest each player, but the database lives in one region: Neon in AWS us-east-1 (N. Virginia). An API request makes several queries, and from a Worker on another continent each one crosses an ocean.

**Decision.** Set the Worker's `placement` to `aws:us-east-1` in `apps/api/wrangler.jsonc`. Cloudflare then runs the API in its data center nearest that region. The web app's files are still served from the location nearest each player.

Smart Placement, which picks a location by itself, wasn't used. It only moves a Worker once it sees steady traffic from several places, and only to places it has already run.

**Consequences.**

- A player far away waits for one long trip per API request, not one per query. Queries take a few milliseconds each.
- The placement region has to follow the database. Moving the database means changing `placement.region`.

## 15. GitHub Actions deploys main once the checks pass

**Context.** Merges to `main` should reach the live app without manual steps, but never when the checks fail. Schema changes have to reach the database along with the code that uses them.

**Decision.** A deploy job in the CI workflow runs after the checks pass on `main`. It applies new migrations to Neon, then deploys the Worker with Wrangler. Cloudflare's own Git integration, Workers Builds, wasn't used: it doesn't wait for GitHub's checks, and its settings live in Cloudflare's dashboard rather than in the repository.

**Consequences.**

- A failing check stops the deploy.
- Migrations run before the new code goes live, so each one has to work with the code that's live at the time. Removing or renaming a column takes two releases.
- GitHub holds a Cloudflare deploy token and the database's connection string. The Worker's own secrets stay in Cloudflare.
- Runs on `main` wait for each other instead of cancelling, so a deploy is never cut off halfway.

## 16. A skull marks games nobody can play any more

**Context.** Online games shut down, like Concord and Highguard, but players who played them still want them in their history. IGDB marks a game Offline when its online services end, yet it does that when only the multiplayer of a campaign game ends too, like Uncharted 2's. Sometimes it leaves the game's own status at Delisted and dates an Offline release on each platform instead. Delisted alone means a game can't be bought any more, not that it can't be played: Forza Horizon 4 is delisted and still runs.

**Decision.** A game is shut down when it plays only online and IGDB says its servers are gone. Online-only means no single-player mode, or an MMO or a battle royale. IGDB says the servers are gone with the game's Offline status, or with an Offline release dated in the past on every one of its platforms. The flag is saved with the game, and cards show a skull for it.

**Consequences.**

- A campaign game whose multiplayer shut down isn't marked, and neither is a delisted game that still runs.
- Shutdowns IGDB doesn't record are missed. Spellbreak, for one, is only marked delisted, with no Offline releases.
- A game that shuts down after a player adds it gets the skull when its saved copy next refreshes, which the hangar sees to once a week (decision 17).

## 17. Saved games refresh after the hangar loads

**Context.** A game's saved copy was only refreshed when someone added the game again, or started it while it was upcoming. So a game added long ago never changed: if its servers shut down, or the endless guess was corrected, the player's hangar never showed it.

**Decision.** When a hangar loads, the API answers from the saved copies, then refreshes the ones over a week old (a day for upcoming games), up to 50 at a time, in one catalog lookup. The refresh carries on after the response. On Cloudflare it's handed to `waitUntil`, and the request's database pool closes once it's done.

**Consequences.**

- The hangar never waits for IGDB. Changes show the next time the list loads.
- A refresh costs two IGDB requests, however many games it covers.
- Migration 0003 marks every saved copy as old, so each hangar picks up the new endless guess and the skull on its first load after the release.
- A game IGDB no longer has keeps its saved copy, and is checked again a week later.

## 18. Email accounts sign in with codes, not passwords

**Context.** People asked for a way to make an account without Google, Discord or Twitch. The usual way is an email address and a password, but storing a password safely means hashing it slowly on purpose. Better Auth's hash (scrypt) took about 75 ms of CPU per sign-in when measured, and Cloudflare's free plan stops a Worker request after 10 ms of CPU.

**Decision.** Creating an account and signing in both work with a 6-digit code sent by email, through Better Auth's email OTP plugin. The code also proves the address is real, so there's no separate verification step.

- Codes work for 10 minutes and allow 5 wrong tries. They're stored hashed.
- Sending a code answers the same for every address, so the form can't be used to find out who has an account. Create account with an address that has one signs in to it, changing nothing.
- A Cloudflare Turnstile check comes before a code is sent, then a limit per network address and a limit of 5 codes an hour per email address. Better Auth logs a failed send and answers as if it worked, so the API passes the failure on, and the form says so.
- Everyone who isn't a guest gets a unique @handle and a display name. A taken handle is swapped for a free one made from the name, so a code is never spent on a refusal.

**Consequences.**

- There's no password to forget, leak or reset. Signing in on a new device needs access to the inbox.
- Each sign-in sends an email, which counts against the sending limit (decision 19).
- Moving to Workers Paid, with 30 s of CPU per request, would allow passwords. They could be added beside codes without changing any account.

## 19. Emails go out through Gmail for now

**Context.** Sign-in codes need an email service that a Worker can use. Cloudflare's Email Service and Resend both need a domain of the app's own, and Cloudflare's also needs Workers Paid. The app runs on its `workers.dev` address and has no domain yet.

**Decision.** The Worker sends from the app's Gmail account over SMTP, with an app password and the `worker-mailer` library, which uses Cloudflare's TCP sockets. Locally, emails are printed in the API's terminal instead.

**Consequences.**

- Gmail allows about 500 emails a day, which covers sign-in codes for now.
- Emails come from a `gmail.com` address, not the app's own domain.
- Changing the account's password revokes the app password, and sending stops until a new one is set.
- Only `src/email/gmail.ts` knows about Gmail. A domain and another service can replace it by changing that file and the Worker's settings.
