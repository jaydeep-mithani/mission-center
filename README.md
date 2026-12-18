# Mission Complete

A game tracker with XP, ranks and achievements. Log the games you own on PC, PlayStation, Xbox, Nintendo and mobile, go play, then come back and file a quick debrief. Debriefs pay XP, and XP moves you up through levels and ranks.

## How it works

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
- **Shut-down games:** a skull marks online games whose servers are gone for good, like Concord. They can still be tracked, for the time you put in.
- **Service record:** your rank, then three tabs. Stats is a dashboard of your lifetime playtime, collection, finish rate, the last 12 weeks of XP, platforms and genres, and every chart has a table view. Achievements has all 56 in 9 categories with your progress on each, folded on phones. Then the XP log.
- **Built for phones:** bottom navigation, bottom sheets, and a short vibration on big moments. Sound effects can be muted, and reduced-motion settings are respected.
- **Start now, sign in later:** visitors can use the app straight away as guests. Signing in keeps your progress on every device, with a code sent by email or with Google, Discord or Twitch. There's no password to remember. A guest who signs in to a new account keeps everything they've logged. Every account has a unique @handle and a display name. Guests can start over, and players can delete their account with everything in it.
- **Fair XP:** rewards can't be farmed by editing the same game back and forth. See [fair play](docs/game-design.md#fair-play).

## Status

Mission Complete is in active development. This release is the web app and its API, with accounts. Next:

- **Hosting** on Cloudflare.
- **An Android app** built with Expo, sharing the same rules engine.
- **Steam import.**

## Stack

| Layer     | Choice                                                                                    |
| --------- | ----------------------------------------------------------------------------------------- |
| Web       | React 19, Vite, TanStack Router and Query, Tailwind CSS 4, Motion                         |
| API       | Hono on Cloudflare Workers, Zod validation                                                |
| Database  | Neon Postgres with Drizzle ORM. PGlite (Postgres in WebAssembly) for local dev and tests  |
| Accounts  | Better Auth: guests, sign-in codes by email, and sign-in with Google, Discord and Twitch  |
| Email     | Gmail over SMTP with worker-mailer. Cloudflare Turnstile keeps bots off the email form    |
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

- **One Worker serves both the web app and the API.** They share an origin, so there's no CORS, and session cookies just work.
- **The API runs beside the database.** The web app's files come from the Cloudflare location nearest each player. API requests run in the one nearest the Neon database in AWS us-east-1, so a player far away waits for one long trip per request instead of one per query.
- **The rules engine runs on both sides.** The API decides what a debrief pays. The web app runs the same code to preview the reward before you file.
- **Every player is an account.** A guest is an account with no sign-in. Signing in moves the guest's progress to the account they sign in with, unless it already has its own.
- **XP is a ledger.** Every award is a row in `xp_events`, with a cached total per player. Each change locks the player's row, so a reward can't be paid twice by double-clicks or parallel requests.

The reasoning behind these choices is in [the decision log](docs/decisions.md).

## Getting started

You need Node 22.19 or later and pnpm 10. Running `corepack enable` installs the pnpm version pinned in `package.json`.

In the repository's root folder:

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173 and select **Continue as guest** to look around, with a built-in sample of 40 games. To search every game and to offer sign-in with Google, Discord or Twitch, [add keys](#settings).

**Continue with email** works without keys. Locally, codes aren't sent: they're printed in the terminal running `pnpm dev`.

`pnpm dev` starts two things:

- **The web app** on port 5173, with Vite. It forwards `/api` to the API.
- **The API** on port 8787, with Node. Its PGlite database is in `apps/api/.data`, and migrations are applied on start.

To start over with no data, stop `pnpm dev`, delete the folder `apps/api/.data` and run `pnpm dev` again.

To try something on a copy of your data, stop `pnpm dev` and copy the folder `apps/api/.data/pglite` to `apps/api/.data/pglite-copy`. Then add this line to `apps/api/.env` and run `pnpm dev` again. Remove the line to go back to your own data.

```sh
PGLITE_DIR=.data/pglite-copy
```

## Settings

Mission Complete runs without any settings. Adding keys turns on the full game catalog and sign-in with Google, Discord and Twitch. [Email sign-in](#email-sign-in) works without keys.

For local development, every key goes in one file, `apps/api/.env`. Create it from the template, in the repository's root folder. Git ignores it, so your keys stay on your machine.

```sh
cp apps/api/.env.example apps/api/.env
```

Keys come in pairs, an ID and a secret. Fill in both to turn something on, or leave both blank. The file is only read at start, so restart `pnpm dev` after changing it.

| Keys                                                     | What they turn on                                | Where you get them                               |
| -------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------ |
| `IGDB_CLIENT_ID`<br>`IGDB_CLIENT_SECRET`                 | Every game in search, with covers and play times | [A Twitch application for IGDB](#igdb-game-data) |
| `AUTH_GOOGLE_CLIENT_ID`<br>`AUTH_GOOGLE_CLIENT_SECRET`   | The "Continue with Google" button                | [A Google OAuth client](#google-sign-in)         |
| `AUTH_DISCORD_CLIENT_ID`<br>`AUTH_DISCORD_CLIENT_SECRET` | The "Continue with Discord" button               | [A Discord application](#discord-sign-in)        |
| `AUTH_TWITCH_CLIENT_ID`<br>`AUTH_TWITCH_CLIENT_SECRET`   | The "Continue with Twitch" button                | [A second Twitch application](#twitch-sign-in)   |
| `AUTH_TURNSTILE_SITE_KEY`<br>`AUTH_TURNSTILE_SECRET_KEY` | The bot check on the email form                  | [Cloudflare's test keys](#email-sign-in)         |

Two of these pairs come from Twitch, because it does two separate jobs here:

- **Game data** uses the `IGDB_` keys. IGDB, the games database, belongs to Twitch, so Twitch issues its keys.
- **Sign-in** uses the `AUTH_TWITCH_` keys, for players who sign in with their Twitch account.

Each job gets its own Twitch application, so the two pairs have different values.

The template also has `DATABASE_URL`. Leave it blank until you [deploy](#deploying).

### IGDB game data

1. Open [your applications](https://dev.twitch.tv/console/apps) in the Twitch developer console and log in. Twitch asks for a verified email address and [two-factor authentication](https://www.twitch.tv/settings/security) before you can add one.
2. Select **Register Your Application** and fill in the form:
   - **Name:** anything that isn't taken on Twitch, such as `mission-complete-igdb-` and your username. Players never see it.
   - **OAuth Redirect URLs:** `http://localhost`, then **Add**. IGDB doesn't use it, but the form needs one.
   - **Category:** any. It makes no difference here.
   - **Client Type:** **Confidential**. The other type has no secret.
3. Select **Create**, then **Manage** beside the new application.
4. Copy the **Client ID** into `IGDB_CLIENT_ID`.
5. Select **New Secret** and copy the secret into `IGDB_CLIENT_SECRET`. If you make another one later, this one stops working.

### Google sign-in

1. [Create a project](https://console.cloud.google.com/projectcreate) in the Google Cloud console, or select one you have. You don't need the free trial it offers.
2. Open [Branding](https://console.cloud.google.com/auth/branding) in the **Google Auth Platform**. The first time, select **Get started** and work through the form:
   - **App name:** what players see when they sign in, such as `Mission Complete`.
   - **User support email** and **Contact Information:** your own email address.
   - **Audience:** **External**, so people outside your organization can sign in.
   - Agree to Google's policy, then select **Continue** and **Create**.
3. Open [Clients](https://console.cloud.google.com/auth/clients), select **Create client** and fill in the form:
   - **Application type:** **Web application**.
   - **Name:** anything. Players never see it.
   - **Authorized JavaScript origins:** leave this empty.
   - **Authorized redirect URIs:** select **Add URI** and enter `http://localhost:5173/api/auth/callback/google`.
4. Select **Create**. Copy the client ID into `AUTH_GOOGLE_CLIENT_ID` and the client secret into `AUTH_GOOGLE_CLIENT_SECRET` straight away, because Google only shows the whole secret once. If you lose it, open the client and select **Add Secret**.

The app's publishing status can stay on **Testing**. The console says only the test users you list can sign in, but that limit [doesn't apply](https://support.google.com/cloud/answer/15549945) to apps that only ask for a name, email address and profile, as this one does.

### Discord sign-in

1. Open [your applications](https://discord.com/developers/applications) in the Discord developer portal, select **New Application** and name it. Players see the name when they sign in.
2. Open **OAuth2** in the application's sidebar.
3. Under **Redirects**, select **Add Redirect**, enter `http://localhost:5173/api/auth/callback/discord` and select **Save Changes**.
4. On the same page, copy the **Client ID** into `AUTH_DISCORD_CLIENT_ID`.
5. Copy the **Client Secret** into `AUTH_DISCORD_CLIENT_SECRET`. If it's hidden, select **Reset Secret** to get a new one.

### Twitch sign-in

This is a second Twitch application, separate from the IGDB one.

1. Open [your applications](https://dev.twitch.tv/console/apps) in the Twitch developer console, select **Register Your Application** and fill in the form:
   - **Name:** what players see when they sign in. It can't be a name that's taken on Twitch.
   - **OAuth Redirect URLs:** `http://localhost:5173/api/auth/callback/twitch`, then **Add**.
   - **Category:** any. It makes no difference here.
   - **Client Type:** **Confidential**.
2. Select **Create**, then **Manage** beside the new application.
3. Copy the **Client ID** into `AUTH_TWITCH_CLIENT_ID`.
4. Select **New Secret** and copy the secret into `AUTH_TWITCH_CLIENT_SECRET`.

### Email sign-in

Email sign-in needs no keys locally. Codes aren't sent: each email is printed in the terminal running `pnpm dev`, and saved as a web page in `apps/api/.data/outbox`, so you can see how it looks.

The bot check on the email form, Cloudflare Turnstile, stays off locally until both of its keys are set. To try it, use Cloudflare's test keys, which always pass without showing anything:

```sh
AUTH_TURNSTILE_SITE_KEY=1x00000000000000000000BB
AUTH_TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

The live site sends real emails, from a Gmail account. [Deploying](#deploying) has the steps.

### Check your keys

Restart `pnpm dev`. The API says what it found:

```text
Mission Complete API on http://127.0.0.1:8787 (catalog: igdb)
Database in .data/pglite. Sign-in for http://localhost:5173: guests, email codes (printed here), google, discord, twitch
```

- **Game data:** `catalog: igdb` means the IGDB keys are in. Without them it's `catalog: sample`.
- **Sign-in:** each provider listed after `email codes` has a "Continue with" button. To see them, open http://localhost:5173 and select the account button at the top right.

If something isn't right:

| What you see                                                                                                        | What to do                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A provider isn't listed, or the catalog is `sample`                                                                 | One key of that pair is blank, or its name is misspelled. Compare `apps/api/.env` with `.env.example`, then restart `pnpm dev`.                                                              |
| `redirect_uri_mismatch` from Google, `Invalid OAuth2 redirect_uri` from Discord, or `redirect_mismatch` from Twitch | The redirect URL in that provider's console has to be exactly the one above: `http`, port `5173`, and no slash at the end. Google can take from five minutes to a few hours to use a change. |
| "Sign-in didn't finish" in the app, and `Failed to validate authorization code` in the terminal                     | The provider refused the secret. Get a new one from its console and replace it in `apps/api/.env`.                                                                                           |

## Deploying

The free plans of Cloudflare Workers and Neon cover this.

1. **Create the database.** In the [Neon console](https://console.neon.tech), create a project in **AWS US East 1 (N. Virginia)**, where the Worker's API runs. For another region, change `placement.region` in `apps/api/wrangler.jsonc` to match, such as `aws:eu-central-1`. Its connection string is under **Connect**. You'll need it twice: with **Connection pooling** off to create the tables, and on for the Worker.

2. **Add the Worker's secrets.** Each `secret put` asks for one value. Wrangler offers to create the Worker if it doesn't exist yet.

   ```sh
   cd apps/api
   pnpm wrangler login
   pnpm wrangler secret put DATABASE_URL
   pnpm wrangler secret put BETTER_AUTH_SECRET
   pnpm wrangler secret put BETTER_AUTH_URL
   pnpm wrangler secret put IGDB_CLIENT_ID
   pnpm wrangler secret put IGDB_CLIENT_SECRET
   ```

   - **`DATABASE_URL`:** the connection string with **Connection pooling** on. Its host name contains `-pooler`.
   - **`BETTER_AUTH_SECRET`:** 32 random characters or more, which sign the session cookies. Make them with `openssl rand -base64 32`.
   - **`BETTER_AUTH_URL`:** the site's address, `https://app.<your-subdomain>.workers.dev`. Your subdomain is on the Cloudflare dashboard's **Workers & Pages** page, under **Account details**.
   - **`IGDB_CLIENT_ID`** and **`IGDB_CLIENT_SECRET`:** the same values as in `apps/api/.env`.

3. **Turn on sign-in**, for each provider you want. In the provider's console, add the site's redirect URL beside the localhost one. Then add the provider's two keys with `pnpm wrangler secret put`.

   | Provider | Redirect URL to add                           | Keys to add                                            |
   | -------- | --------------------------------------------- | ------------------------------------------------------ |
   | Google   | `<BETTER_AUTH_URL>/api/auth/callback/google`  | `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`   |
   | Discord  | `<BETTER_AUTH_URL>/api/auth/callback/discord` | `AUTH_DISCORD_CLIENT_ID`, `AUTH_DISCORD_CLIENT_SECRET` |
   | Twitch   | `<BETTER_AUTH_URL>/api/auth/callback/twitch`  | `AUTH_TWITCH_CLIENT_ID`, `AUTH_TWITCH_CLIENT_SECRET`   |

   With the address above, Google's is `https://app.<your-subdomain>.workers.dev/api/auth/callback/google`.

4. **Turn on email sign-in.** It needs a Gmail account to send codes from, and a Cloudflare Turnstile widget, the check that keeps bots off the form. Until all four of its secrets are set, the live site works as before, without email sign-in. Run the `secret put` commands below in `apps/api`, and paste each value when Wrangler asks for it.

   1. **Make a Gmail app password.** Sign in to the Google account the emails should come from, such as the app's own Gmail. Then:
      1. Open [2-Step Verification](https://myaccount.google.com/signinoptions/twosv) and turn it on, if it isn't on already. App passwords need it. Use a phone or an authenticator app for the second step, because an account that only uses security keys can't make app passwords.
      2. Open [App passwords](https://myaccount.google.com/apppasswords). Enter a name you'll recognize, such as `Mission Complete Worker`, and select **Create**.
      3. Google shows a 16-letter password once, so keep its window open until it's pasted. Copy it, run `pnpm wrangler secret put EMAIL_GMAIL_APP_PASSWORD` and paste it. Spaces in it don't matter.
      4. Run `pnpm wrangler secret put EMAIL_GMAIL_ADDRESS` and enter the Gmail address, such as `name@gmail.com`.

   2. **Make a Turnstile widget.** Open [Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) in the Cloudflare dashboard and select **Add widget**. Then fill in the form:
      - **Widget name:** one you'll recognize, such as `Mission Complete sign-in`.
      - **Region:** **Rest of World**, unless the visitors are in China. It can't be changed later.
      - **Hostname management:** add the site's host name, `app.<your-subdomain>.workers.dev`, without `https://`.
      - **Widget mode:** **Managed**. Cloudflare asks for a tick only when a visitor looks like a bot, and the app keeps the check out of sight otherwise.
      - **Pre-clearance support:** leave it off.

      Select **Create**. The next page shows two keys:
      1. Copy the **Site Key**. Run `pnpm wrangler secret put AUTH_TURNSTILE_SITE_KEY` and paste it.
      2. Copy the **Secret Key**. Run `pnpm wrangler secret put AUTH_TURNSTILE_SECRET_KEY` and paste it.

   You can add the four secrets in the Cloudflare dashboard instead. Open the Worker on the **Workers & Pages** page, then **Settings**, and select **Add** under **Variables and Secrets**. Choose the type **Secret** for each.

   If the live site doesn't offer email sign-in, or codes don't arrive:

   | What you see                    | What to do                                                                                                                                                                                                                                                             |
   | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | No "Continue with email" button | One of the four secrets is missing, or its name is misspelled.                                                                                                                                                                                                         |
   | "The code couldn't be sent"     | Open the Worker's logs in the dashboard and look for `Couldn't send a code`. An authentication error means Gmail refused the app password. Google revokes app passwords when the account's password changes, so make a new one and replace `EMAIL_GMAIL_APP_PASSWORD`. |
   | "The bot check didn't pass"     | The two Turnstile keys come from different widgets, or the widget's host names don't include the site's.                                                                                                                                                               |

5. **Deploy**, from GitHub or by hand.

   **From GitHub.** The CI workflow deploys every push to `main` once the checks pass. It applies new migrations to the database first, then deploys the Worker. It needs three settings, which go on GitHub under the repository's **Settings**, then **Secrets and variables** > **Actions**.

   1. **Make a deploy token.** Open the [Account API tokens](https://dash.cloudflare.com/?to=/:account/api-tokens) page in the Cloudflare dashboard and select **Create Token**. Then fill in the form:
      - **Token name:** one you'll recognize, such as `GitHub Actions deploy`.
      - **Permission policies:** select **Edit Cloudflare Workers**, and nothing else.
      - **Token expiration:** your choice. When a token runs out, the live app keeps working, but deploys fail until you make a new token and replace the secret.
      - **Client IP address filtering:** leave it empty. GitHub's deploys come from addresses that keep changing, so a filter would block them.

      Select **Review token**, then **Create token**. Copy the token straight away, because Cloudflare shows it only once.

   2. **Add two secrets.** On the **Secrets** tab, select **New repository secret** for each one:
      - `CLOUDFLARE_API_TOKEN`: the token.
      - `DATABASE_URL`: the connection string with **Connection pooling** off, to create the tables.

   3. **Add the account ID last**, because it turns the deploys on. On the **Variables** tab, select **New repository variable**. Name it `CLOUDFLARE_ACCOUNT_ID`, and paste your account ID from the **Workers & Pages** page, under **Account details**. It has to be a variable, not a secret: the workflow checks it to decide whether to deploy, and GitHub doesn't allow secrets in that check.

   Then push to `main`. To deploy without a new commit, open the **Actions** tab, select **CI**, then **Run workflow**.

   **By hand.** Put the connection string with **Connection pooling** off into `apps/api/.env` as `DATABASE_URL`. Then run this from the repository root. Use `run deploy`, because `pnpm deploy` is a different, built-in pnpm command.

   ```sh
   pnpm --filter @mission-complete/api db:migrate
   pnpm build
   pnpm --filter @mission-complete/api run deploy
   ```

## Scripts

| Command                                           | What it does                                                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                        | Starts the API and the web app in watch mode                                                                                                 |
| `pnpm check`                                      | Runs everything CI runs: lint, format check, type-check, tests and build                                                                     |
| `pnpm test`                                       | Runs the tests (Vitest)                                                                                                                      |
| `pnpm lint`, `pnpm format`                        | Lints with ESLint, formats with Prettier                                                                                                     |
| `pnpm --filter @mission-complete/api db:generate` | Writes a migration for changes to `apps/api/src/db/schema.ts`                                                                                |
| `pnpm --filter @mission-complete/api db:migrate`  | Applies the migrations to the Neon database in `DATABASE_URL`                                                                                |
| `pnpm --filter @mission-complete/api dev:worker`  | Runs the real Worker on http://localhost:8787 against Neon. Run `pnpm build` first, and create `apps/api/.dev.vars` from `.dev.vars.example` |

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
