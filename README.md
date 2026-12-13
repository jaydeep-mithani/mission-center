# Mission Complete

A game tracker that plays like a game. Log the games you own on PC, PlayStation, Xbox, Nintendo and mobile, go play, then come back and file a quick debrief. Every debrief pays XP, and XP earns levels, ranks and achievements.

## How it plays

1. **Acquire.** Search for any game and add it on the platform you own it on. Or mark it as a target, for your wishlist.
2. **Play.** That's the mission.
3. **Debrief.** Log progress, hours and status in a few taps. Before you file, the sheet shows exactly what the debrief will pay.
4. **Get rewarded.** Small updates get a quick toast. Big moments (finishing a game, going platinum, levelling up, earning an achievement) get a full reveal: award lines, the XP counting up, the bar filling, promotions, achievements, then your next achievement.

HQ then recommends what to play next. A game that has waited a year or more pays a cold-case bonus when you finish it. And the loop starts again.

Every rule and number is in [the game design](docs/game-design.md).

## Features

- **HQ:** your rank and XP, games in progress, a recommended next game, the next three achievements (each from a different category), a daily intel drop about one of your games, and recent XP. On phones, the achievements and recent XP fold down to a line each.
- **Hangar:** your games as cover cards, sorted into Active, Briefed (owned, not started), Accomplished, Shelved (started, then put down), Targets and a Hall of Fame of favourites. A star on every card adds it to the Hall of Fame in one tap. You can filter by name and platform.
- **Cards that feel like cards:** covers tilt toward the pointer and catch the light. Finished games get a gold edge, and platinum ones a foil shine.
- **Acquire:** browse carousels of what's popular right now, new arrivals, the most anticipated games and all-time greats, and explore each list in full on its own page. Or search, with ideas taken from what players are looking up on IGDB. Each game shows its intel from IGDB: critic and player scores, The Game Awards, working titles, who made it and games like it. New games default to the platform you use most.
- **Endless games:** online shooters, MMOs and other games with no ending have no finish line. They pay service ribbons for hours played instead. The catalog guesses which games are endless, and a small switch beside the statuses changes it.
- **Release dates:** a game that isn't out yet can be a target or a pre-order, and nothing more until it's out.
- **Service record:** your rank, then three tabs. Stats is a dashboard of your lifetime playtime, collection, finish rate, the last 12 weeks of XP, platforms and genres, and every chart has a table view. Achievements has all 56 in 9 categories with your progress on each, folded on phones. Then the XP log.
- **Built for phones:** bottom navigation, bottom sheets, and a short vibration on big moments. Sound effects can be muted, and reduced-motion settings are respected.
- **Fair XP:** rewards can't be farmed by editing the same game back and forth. See [fair play](docs/game-design.md#fair-play).

## Status

Mission Complete is in active development. This first release is the web app and its API. Next:

- **Accounts.** Until they land, the hosted API refuses player routes and the web app says sign-in is on its way. Locally, everything runs as a single player.
- **Hosting** on Cloudflare.
- **An Android app** built with Expo, sharing the same rules engine.
- **Steam import.**

## Stack

| Layer     | Choice                                                                                    |
| --------- | ----------------------------------------------------------------------------------------- |
| Web       | React 19, Vite, TanStack Router and Query, Tailwind CSS 4, Motion                         |
| API       | Hono on Cloudflare Workers, Zod validation                                                |
| Database  | Neon Postgres with Drizzle ORM. PGlite (Postgres in WebAssembly) for local dev and tests  |
| Game data | IGDB, with a copy of each tracked game kept in Postgres                                   |
| Shared    | `@mission-complete/core`: the rules engine and API contracts, used by the API and the web |
| Tooling   | pnpm workspaces, Turborepo, TypeScript, ESLint, Prettier, Vitest, GitHub Actions          |

## Architecture

```mermaid
flowchart LR
  browser["Browser: React app"]
  subgraph cloudflare["Cloudflare Worker"]
    assets["Static files"]
    api["Hono API"]
  end
  core[["packages/core: rules engine"]]
  neon[("Neon Postgres")]
  igdb["IGDB API"]

  browser -- "pages and assets" --> assets
  browser -- "/api/*" --> api
  api --> neon
  api --> igdb
  core -. "decides rewards" .-> api
  core -. "previews rewards" .-> browser
```

- **One Worker serves both the web app and the API.** They share an origin, so there's no CORS, and session cookies will just work when accounts arrive.
- **The rules engine runs on both sides.** The API decides what a debrief pays. The web app runs the same code to preview the reward before you file.
- **XP is a ledger.** Every award is a row in `xp_events`, with a cached total per player. Each change locks the player's row, so a reward can't be paid twice by double-clicks or parallel requests.

The reasoning behind these choices is in [the decision log](docs/decisions.md).

## Getting started

You need Node 22.12 or later and pnpm 10. Running `corepack enable` installs the pnpm version pinned in `package.json`.

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173.

`pnpm dev` starts two things:

- **The API** on port 8787. It runs on Node, with a PGlite database stored in `apps/api/.data` and migrations applied on start.
- **The web app** on Vite, which forwards `/api` to the API.

To start over, stop both and delete `apps/api/.data`.

### Real game data

Without keys, search covers a built-in sample of 40 games. To get every game, with covers and play times, add IGDB keys:

1. Create an application in the [Twitch developer console](https://dev.twitch.tv/console/apps). Twitch asks for two-factor authentication first.
   - OAuth redirect URL: `http://localhost`
   - Client type: Confidential, so it gets a secret.
2. Copy `apps/api/.env.example` to `apps/api/.env` and fill in `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`.
3. Restart `pnpm dev`.

## Deploying

The free plans of Cloudflare Workers and Neon cover this.

1. **Create a database.** In a new Neon project, copy the direct (unpooled) connection string into `apps/api/.env` as `DATABASE_URL`. Then apply the migrations:

   ```sh
   pnpm --filter @mission-complete/api db:migrate
   ```

2. **Add the Worker's secrets.** `DATABASE_URL` here is Neon's pooled connection string. Wrangler offers to create the Worker if it doesn't exist yet.

   ```sh
   cd apps/api
   pnpm wrangler login
   pnpm wrangler secret put DATABASE_URL
   pnpm wrangler secret put IGDB_CLIENT_ID
   pnpm wrangler secret put IGDB_CLIENT_SECRET
   ```

3. **Build and deploy.** Run this from the repository root. Use `run deploy`, because `pnpm deploy` is a different, built-in pnpm command.

   ```sh
   pnpm build
   pnpm --filter @mission-complete/api run deploy
   ```

## Scripts

| Command                                           | What it does                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                        | Starts the API and the web app in watch mode                             |
| `pnpm check`                                      | Runs everything CI runs: lint, format check, type-check, tests and build |
| `pnpm test`                                       | Runs the tests (Vitest)                                                  |
| `pnpm lint`, `pnpm format`                        | Lints with ESLint, formats with Prettier                                 |
| `pnpm --filter @mission-complete/api db:generate` | Writes a migration for changes to `apps/api/src/db/schema.ts`            |
| `pnpm --filter @mission-complete/api dev:worker`  | Runs the real Worker locally against Neon. Needs `apps/api/.dev.vars`    |

## Project layout

```text
apps/
  api/      Hono API: routes, services, Drizzle schema and migrations, IGDB client
  web/      React app: pages, the rewards layer, components
packages/
  core/     Rules engine and API contracts, shared by the API and the web app
docs/       Game design and the decision log
```

## Credits

Game data comes from [IGDB](https://www.igdb.com).

## License

[MIT](LICENSE)
