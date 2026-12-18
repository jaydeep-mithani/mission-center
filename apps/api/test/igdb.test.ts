import type { GameMode } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import { IgdbCatalog, isEndless, searchTerm, type IgdbOptions } from "../src/catalog/igdb";
import { CatalogUnavailableError } from "../src/catalog/provider";

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const GAMES_URL = "https://api.igdb.com/v4/games";
const MULTIQUERY_URL = "https://api.igdb.com/v4/multiquery";
const POPULARITY_URL = "https://api.igdb.com/v4/popularity_primitives";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const witcher = {
  id: 1942,
  name: "The Witcher 3: Wild Hunt",
  slug: "the-witcher-3-wild-hunt",
  first_release_date: 1431993600,
  cover: { image_id: "co1wyy" },
  platforms: [
    { id: 130, name: "Nintendo Switch" },
    { id: 6, name: "PC (Microsoft Windows)" },
    { id: 48, name: "PlayStation 4" },
  ],
  genres: [{ name: "Role-playing (RPG)" }],
  game_type: 0,
};

const expansion = {
  id: 12503,
  name: "The Witcher 3: Wild Hunt - Blood and Wine",
  platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
  game_type: 2,
};

/** A main game on PC, for tests that only care about ranking. */
const game = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
  game_type: 0,
  ...extra,
});

const token = () => json({ access_token: "token-1", expires_in: 5_000_000 });
/** True for the query that matches slugs, rather than IGDB's own search. */
const isSlugQuery = (call: Call) => call.body.includes("slug ~");

interface Call {
  url: string;
  body: string;
  headers: Record<string, string>;
}

/** A stand-in for Twitch and IGDB that records every request. */
function fakeIgdb(
  handle: (url: string, call: Call) => Response,
  options: Partial<IgdbOptions> = {},
) {
  const calls: Call[] = [];
  const catalog = new IgdbCatalog({
    clientId: "client-id",
    clientSecret: "client-secret",
    ...options,
    fetch: (url, init = {}) => {
      const call = {
        url,
        // The catalog only ever sends text or form bodies.
        body:
          typeof init.body === "string" || init.body instanceof URLSearchParams
            ? init.body.toString()
            : "",
        headers: Object.fromEntries(new Headers(init.headers).entries()),
      };
      calls.push(call);
      return Promise.resolve(handle(url, call));
    },
  });
  const count = (url: string) => calls.filter((call) => call.url === url).length;
  return { catalog, calls, count };
}

describe("IgdbCatalog", () => {
  it("searches IGDB and maps the results, leaving out DLC", async () => {
    const igdb = fakeIgdb((url) =>
      url === TOKEN_URL
        ? json({ access_token: "token-1", expires_in: 5_000_000 })
        : json([witcher, expansion]),
    );
    const results = await igdb.catalog.search("witcher 3");

    expect(results).toEqual([
      {
        id: "igdb:1942",
        source: "igdb",
        name: "The Witcher 3: Wild Hunt",
        slug: "the-witcher-3-wild-hunt",
        coverUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1wyy.jpg",
        releaseYear: 2015,
        platforms: [
          { id: 6, name: "PC (Microsoft Windows)", family: "pc" },
          { id: 48, name: "PlayStation 4", family: "playstation" },
          { id: 130, name: "Nintendo Switch", family: "nintendo" },
        ],
        genres: ["Role-playing (RPG)"],
        timeToBeatHours: null,
        mainStoryHours: null,
        completionistHours: null,
        releaseDate: "2015-05-19",
        releasePrecision: "day",
        modes: [],
        endless: false,
        shutDown: false,
      },
    ]);

    const [tokenCall, searchCall] = igdb.calls;
    // The secret travels in the body, never in the URL.
    expect(tokenCall?.url).toBe(TOKEN_URL);
    expect(tokenCall?.body).toContain("grant_type=client_credentials");
    expect(searchCall?.url).toBe("https://api.igdb.com/v4/games");
    expect(searchCall?.headers).toMatchObject({
      "client-id": "client-id",
      authorization: "Bearer token-1",
    });
    expect(searchCall?.body).toMatch(
      /^search "witcher 3"; fields .+; where version_parent = null; limit \d+;$/,
    );
    // A second query finds the most-rated games whose slug has every word.
    expect(igdb.calls.filter(isSlugQuery).map((call) => call.body)).toEqual([
      expect.stringMatching(
        /^fields .+; where slug ~ \*"witcher"\* & slug ~ \*"3"\* & version_parent = null; sort total_rating_count desc; limit \d+;$/,
      ),
    ]);
  });

  it("ranks famous games above obscure matches and leaves out what can't be tracked", async () => {
    const shooter = game(1, "Hades"); // A 1995 game nobody has rated
    const roguelike = game(2, "Hades", { total_rating_count: 1823 });
    const sequel = game(3, "Hades II", { total_rating_count: 187 });
    const soundtrack = game(4, "Hades Soundtrack", { game_type: 13 }); // Pack / Addon
    const announced = game(5, "Hades Remastered", { platforms: [] });
    const shades = game(6, "Shades of Doom", { total_rating_count: 50 }); // "s-hades" in its slug
    const igdb = fakeIgdb((url, call) => {
      if (url === TOKEN_URL) return token();
      // IGDB orders by how well the name matches, so the old shooter comes first.
      return isSlugQuery(call)
        ? json([roguelike, sequel, shades])
        : json([shooter, soundtrack, announced, roguelike]);
    });

    const results = await igdb.catalog.search("hades");
    expect(results.map((result) => result.id)).toEqual(["igdb:2", "igdb:3", "igdb:1"]);
  });

  it("finds half-typed words, in any order, through slugs", async () => {
    const violet = game(1, "Pokémon Violet", { total_rating_count: 135 });
    const dlc = game(2, "Pokémon Violet: The Teal Mask", { game_type: 2 });
    const igdb = fakeIgdb((url, call) => {
      if (url === TOKEN_URL) return token();
      // IGDB's own search only matches whole words, so it finds nothing for "vio".
      return isSlugQuery(call) ? json([violet, dlc]) : json([]);
    });

    const results = await igdb.catalog.search("Pokémon vio");
    expect(results.map((result) => result.name)).toEqual(["Pokémon Violet"]);
    expect(igdb.calls.find(isSlugQuery)?.body).toContain(
      'where slug ~ *"pokemon"* & slug ~ *"vio"* &',
    );
  });

  it("only uses IGDB's search when no word can appear in a slug", async () => {
    const igdb = fakeIgdb((url) => (url === TOKEN_URL ? token() : json([witcher])));
    expect(await igdb.catalog.search("ウィッチャー")).toHaveLength(1);
    expect(igdb.count(GAMES_URL)).toBe(1);
  });

  it("matches names without accents or punctuation", async () => {
    const igdb = fakeIgdb((url) =>
      url === TOKEN_URL
        ? token()
        : json([
            game(1, "Red Alert", { total_rating_count: 40 }),
            game(2, "Pokémon: Red Version", { total_rating_count: 40 }),
          ]),
    );

    const results = await igdb.catalog.search("pokemon red");
    expect(results.map((result) => result.name)).toEqual(["Pokémon: Red Version", "Red Alert"]);

    const apostrophes = fakeIgdb((url) =>
      url === TOKEN_URL
        ? token()
        : json([game(3, "Creed: Rise to Glory"), game(4, "Assassin's Creed")]),
    );
    const creed = await apostrophes.catalog.search("assassins creed");
    expect(creed.map((result) => result.name)).toEqual([
      "Assassin's Creed",
      "Creed: Rise to Glory",
    ]);
  });

  it("reuses its token and caches searches", async () => {
    const igdb = fakeIgdb((url) =>
      url === TOKEN_URL
        ? json({ access_token: "token-1", expires_in: 5_000_000 })
        : json([witcher]),
    );
    await igdb.catalog.search("witcher");
    await igdb.catalog.search("Witcher");
    await igdb.catalog.search("zelda");

    expect(igdb.count(TOKEN_URL)).toBe(1);
    // Two searches each, for the two different terms.
    expect(igdb.count(GAMES_URL)).toBe(4);
  });

  it("gets a new token when IGDB rejects the old one", async () => {
    let tokens = 0;
    let searches = 0;
    const igdb = fakeIgdb((url) => {
      if (url === TOKEN_URL) {
        tokens += 1;
        return json({ access_token: `token-${tokens}`, expires_in: 5_000_000 });
      }
      searches += 1;
      return searches === 1 ? json({ message: "Unauthorized" }, 401) : json([witcher]);
    });

    const results = await igdb.catalog.search("witcher");
    expect(results).toHaveLength(1);
    expect(igdb.calls.at(-1)?.headers.authorization).toBe("Bearer token-2");
  });

  it("waits and tries again when over IGDB's rate limit", async () => {
    const waits: number[] = [];
    const sleep = (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    };
    let searches = 0;
    const igdb = fakeIgdb(
      (url) => {
        if (url === TOKEN_URL) return token();
        searches += 1;
        return searches === 1 ? json({ message: "Too Many Requests" }, 429) : json([witcher]);
      },
      { sleep },
    );
    expect(await igdb.catalog.search("witcher")).toHaveLength(1);
    expect(waits).toEqual([300]);

    const busy = fakeIgdb((url) => (url === TOKEN_URL ? token() : json([], 429)), { sleep });
    await expect(busy.catalog.search("witcher")).rejects.toThrow("IGDB answered 429");
    // Each of the two searches tries three times in all.
    expect(busy.count(GAMES_URL)).toBe(6);
  });

  it("looks up a game with its play times", async () => {
    const igdb = fakeIgdb((url) => {
      if (url === TOKEN_URL) return json({ access_token: "token-1", expires_in: 5_000_000 });
      if (url.endsWith("/game_time_to_beats")) {
        return json([{ game_id: 1942, hastily: 135_360, normally: 185_400, completely: 582_480 }]);
      }
      return json([witcher]);
    });

    const game = await igdb.catalog.getGame("igdb:1942");
    expect(game).toMatchObject({
      timeToBeatHours: 51.5,
      mainStoryHours: 37.6,
      completionistHours: 161.8,
    });
    expect(await igdb.catalog.getGame("sample:1")).toBeNull();
    expect(await igdb.catalog.getGame("igdb:1942")).toEqual(game);
    expect(igdb.count(GAMES_URL)).toBe(1);
  });

  it("looks up many games at once, leaving out the ones it doesn't have", async () => {
    const igdb = fakeIgdb((url) => {
      if (url === TOKEN_URL) return token();
      if (url.endsWith("/game_time_to_beats")) {
        return json([{ game_id: 1942, hastily: 135_360, normally: 185_400, completely: 582_480 }]);
      }
      return json([witcher, game(7, "Concord", { game_modes: [2], game_status: 5 })]);
    });

    const games = await igdb.catalog.getGames(["igdb:1942", "igdb:7", "igdb:8", "sample:1"]);
    expect(
      games.map(({ id, timeToBeatHours, shutDown }) => [id, timeToBeatHours, shutDown]),
    ).toEqual([
      ["igdb:1942", 51.5, false],
      ["igdb:7", null, true],
    ]);
    const sent = (endpoint: string) => igdb.calls.find((call) => call.url.endsWith(endpoint))?.body;
    expect(sent("/games")).toContain("where id = (1942,7,8); limit 3;");
    expect(sent("/game_time_to_beats")).toContain("where game_id = (1942,7,8); limit 3;");
    expect(await igdb.catalog.getGames(["sample:1"])).toEqual([]);
    expect(igdb.count(GAMES_URL)).toBe(1);
  });

  it("answers from one search when the other fails, without caching that", async () => {
    const igdb = fakeIgdb((url, call) => {
      if (url === TOKEN_URL) return token();
      return isSlugQuery(call) ? json([], 500) : json([witcher]);
    });

    expect(await igdb.catalog.search("witcher")).toHaveLength(1);
    await igdb.catalog.search("witcher");
    expect(igdb.count(GAMES_URL)).toBe(4);
  });

  it("reports IGDB being down or refusing", async () => {
    const down = new IgdbCatalog({
      clientId: "client-id",
      clientSecret: "client-secret",
      fetch: () => Promise.reject(new TypeError("fetch failed")),
    });
    await expect(down.search("witcher")).rejects.toBeInstanceOf(CatalogUnavailableError);

    const refusing = fakeIgdb((url) =>
      url === TOKEN_URL ? json({ access_token: "token-1", expires_in: 5_000_000 }) : json([], 500),
    );
    await expect(refusing.catalog.search("witcher")).rejects.toThrow("IGDB answered 500");
  });

  it("knows when a game comes out, and how exact the date is", async () => {
    const results = [
      // "2028": IGDB keeps a year as its last day.
      game(1, "Year Only", {
        first_release_date: 1861833600,
        release_dates: [{ date: 1861833600, date_format: 2 }],
      }),
      game(2, "Q3", {
        first_release_date: 1822262400,
        release_dates: [{ date: 1822262400, date_format: 5 }],
      }),
      game(3, "Announced", { release_dates: [{ date_format: 7 }, { date_format: 7 }] }),
      game(4, "Rumored", { game_status: 7 }),
      game(5, "Unknown"),
    ];
    const igdb = fakeIgdb((url, call) =>
      url === TOKEN_URL ? token() : isSlugQuery(call) ? json([]) : json(results),
    );
    const releases = (await igdb.catalog.search("release")).map(
      ({ name, releaseDate, releasePrecision }) => [name, releaseDate, releasePrecision],
    );
    expect(releases).toEqual([
      ["Year Only", "2028-12-31", "year"],
      ["Q3", "2027-09-30", "quarter"],
      ["Announced", null, "tba"],
      ["Rumored", null, "tba"],
      ["Unknown", null, null],
    ]);
  });

  it("guesses which games never end from their modes, genres and keywords", async () => {
    const endless = (
      modes: GameMode[],
      extra: { id?: number; genres?: string[]; keywords?: number[]; coopCampaign?: boolean } = {},
    ) => isEndless({ id: 1, genres: [], keywords: [], coopCampaign: false, ...extra, modes });
    expect(endless(["single", "multiplayer", "battle-royale"])).toBe(true);
    expect(endless(["multiplayer", "mmo"])).toBe(true);
    expect(endless(["multiplayer", "coop"], { genres: ["Strategy", "MOBA"] })).toBe(true);
    // Valorant: multiplayer only.
    expect(endless(["multiplayer"], { genres: ["Shooter"] })).toBe(true);
    // It Takes Two is multiplayer only too, but it's a co-op campaign with an ending. Its
    // sequel isn't marked as one yet, but co-op on one screen gives it away.
    expect(endless(["multiplayer", "coop", "split-screen"], { coopCampaign: true })).toBe(false);
    expect(endless(["multiplayer", "coop", "split-screen"])).toBe(false);
    // Sea of Thieves: online co-op only, and no end.
    expect(endless(["multiplayer", "coop"], { genres: ["Adventure"] })).toBe(true);
    // A single-player mode means a campaign to finish...
    expect(endless(["single", "multiplayer"], { genres: ["Shooter"] })).toBe(false);
    // ...even when the multiplayer is tagged as competitive, like Black Flag's "matchmaking" or
    // Call of Duty 4's "e-sports".
    expect(endless(["single", "multiplayer", "coop"], { keywords: [6502] })).toBe(false);
    expect(endless(["single", "multiplayer", "split-screen"], { keywords: [1655, 9360] })).toBe(
      false,
    );
    // A multiplayer-only game tagged as competitive never ends, even with co-op on one screen...
    expect(endless(["multiplayer", "coop", "split-screen"], { keywords: [1655] })).toBe(true);
    // ...unless it has a story too.
    expect(endless(["multiplayer", "coop", "split-screen"], { keywords: [1655, 1379] })).toBe(
      false,
    );
    // Corrections: Counter-Strike 2, whose bot matches IGDB lists as single player along with a
    // co-op campaign, Rocket League, whose single player is bot matches, and Forza Horizon 4,
    // whose battle royale was a side mode.
    expect(endless(["single", "multiplayer"], { id: 242408, coopCampaign: true })).toBe(true);
    expect(endless(["single", "multiplayer", "split-screen"], { id: 11198 })).toBe(true);
    expect(endless(["single", "multiplayer", "coop", "battle-royale"], { id: 82090 })).toBe(false);
    expect(endless([])).toBe(false);

    const igdb = fakeIgdb((url, call) =>
      url === TOKEN_URL
        ? token()
        : isSlugQuery(call)
          ? json([])
          : json([
              game(1, "Valorant", { game_modes: [2], genres: [{ name: "Shooter" }] }),
              game(2, "Assassin's Creed IV Black Flag", {
                game_modes: [1, 2, 3],
                keywords: [6502],
              }),
            ]),
    );
    const results = await igdb.catalog.search("valorant");
    expect(results.map(({ name, modes, endless }) => [name, modes, endless])).toEqual([
      ["Valorant", ["multiplayer"], true],
      ["Assassin's Creed IV Black Flag", ["single", "multiplayer", "coop"], false],
    ]);
    expect(igdb.calls.find((call) => call.url === GAMES_URL)?.body).toContain("keywords");
  });

  describe("marks games whose servers have shut down", () => {
    const DAY = 86_400;
    const NOW = Date.UTC(2026, 11, 18) / 1000;
    const year = (value: number) => Date.UTC(value, 0, 1) / 1000;
    const pc = { id: 6, name: "PC (Microsoft Windows)" };
    const ps5 = { id: 167, name: "PlayStation 5" };
    const xbox = { id: 169, name: "Xbox Series X|S" };
    const android = { id: 34, name: "Android" };
    const ios = { id: 39, name: "iOS" };
    // IGDB's release statuses and regions.
    const [EARLY_ACCESS, OFFLINE, CANCELLED, FULL_RELEASE] = [3, 4, 5, 6];
    const [JAPAN, WORLDWIDE, KOREA] = [5, 8, 9];
    const release = (
      platform: { id: number },
      date: number,
      status: number,
      region = WORLDWIDE,
    ) => ({
      platform: platform.id,
      date,
      status,
      release_region: region,
    });
    const offline = (platform: { id: number }, date: number, region = WORLDWIDE) =>
      release(platform, date, OFFLINE, region);

    /** Searches a fake IGDB that finds these games, and says which came back shut down. */
    async function shutDownByName(results: readonly object[]) {
      const igdb = fakeIgdb(
        (url, call) => (url === TOKEN_URL ? token() : isSlugQuery(call) ? json([]) : json(results)),
        { now: () => NOW * 1000 },
      );
      const found = await igdb.catalog.search("servers");
      return {
        shutDown: Object.fromEntries(found.map(({ name, shutDown }) => [name, shutDown])),
        query: igdb.calls.find((call) => call.url === GAMES_URL)?.body,
      };
    }

    it("when they play only online", async () => {
      const { shutDown, query } = await shutDownByName([
        game(1, "Concord", { game_modes: [2], game_status: 5 }),
        // Delisted, but IGDB dates the shutdown on every platform.
        game(2, "Highguard", {
          game_modes: [2],
          game_status: 8,
          platforms: [pc, ps5],
          release_dates: [offline(pc, NOW - 30 * DAY), offline(ps5, NOW - 30 * DAY)],
        }),
        // Cancelled on consoles, so it only had to shut down on PC.
        game(3, "The Day Before", {
          game_modes: [2, 3, 5],
          game_status: 8,
          platforms: [pc, ps5, xbox],
          release_dates: [
            release(pc, year(2023), EARLY_ACCESS),
            release(ps5, year(2023), CANCELLED),
            release(xbox, year(2023), CANCELLED),
            offline(pc, year(2024)),
          ],
        }),
        // An MMO plays only online, single-player mode or not.
        game(4, "The Crew", { game_modes: [1, 2, 3, 5], game_status: 5 }),
        // Shut down on one platform, but still up on the other.
        game(5, "Fortnite", {
          game_modes: [1, 2, 6],
          platforms: [pc, ps5],
          release_dates: [offline(ps5, NOW - 30 * DAY)],
        }),
        // A shutdown that's only announced.
        game(6, "Mario Kart Tour", {
          game_modes: [2],
          release_dates: [offline(pc, NOW + 30 * DAY)],
        }),
        // No modes to go on.
        game(7, "Mystery", { game_status: 5 }),
      ]);

      expect(shutDown).toEqual({
        Concord: true,
        Highguard: true,
        "The Day Before": true,
        "The Crew": true,
        Fortnite: false,
        "Mario Kart Tour": false,
        Mystery: false,
      });
      expect(query).toContain("release_dates.status");
      expect(query).toContain("release_dates.release_region");
      expect(query).toContain("multiplayer_modes.lancoop");
    });

    it("when their single-player mode needed the servers too", async () => {
      const offlineGame = (
        id: number,
        name: string,
        released: number,
        extra: Record<string, unknown>,
      ) => game(id, name, { game_status: 5, first_release_date: year(released), ...extra });

      const { shutDown } = await shutDownByName([
        // IGDB marks a game offline when only its multiplayer shut down. Before 2013, a
        // single-player mode beside online play was a campaign.
        offlineGame(1, "Uncharted 2", 2009, { game_modes: [1, 2, 3] }),
        // Since then, it can be solo play on the servers. Co-op through the campaign is online.
        offlineGame(2, "Babylon's Fall", 2022, {
          game_modes: [1, 2, 3],
          multiplayer_modes: [{ campaigncoop: true }],
        }),
        // Local multiplayer, or a story, means a campaign that plays without the servers.
        offlineGame(3, "Guitar Hero Live", 2015, { game_modes: [1, 2, 3, 4] }),
        offlineGame(4, "Minecraft: PlayStation 4 Edition", 2014, {
          game_modes: [1, 2],
          multiplayer_modes: [{ offlinecoop: true }],
        }),
        offlineGame(5, "TMNT: Out of the Shadows", 2013, {
          game_modes: [1, 2, 3],
          keywords: [1379],
        }),
        // Without online play, offline only means delisted.
        offlineGame(6, "Transport Giant", 2014, { game_modes: [1] }),
        // Free-to-play games run on their servers, even played alone...
        offlineGame(7, "Dauntless", 2019, { game_modes: [1, 2, 3], keywords: [2385] }),
        // ...unless IGDB says it's only the multiplayer that died.
        offlineGame(8, "Doritos Crash Course 2", 2013, {
          game_modes: [1, 2],
          keywords: [2385, 9927],
        }),
        // So do games only on phones.
        offlineGame(9, "Pokémon Duel", 2016, { game_modes: [1, 2], platforms: [android, ios] }),
        // Corrections, both ways.
        offlineGame(7687, "Battleborn", 2016, { game_modes: [1, 2, 3, 4] }),
        offlineGame(14389, "Friday the 13th: The Game", 2017, { game_modes: [1, 2, 3] }),
      ]);

      expect(shutDown).toEqual({
        "Uncharted 2": false,
        "Babylon's Fall": true,
        "Guitar Hero Live": false,
        "Minecraft: PlayStation 4 Edition": false,
        "TMNT: Out of the Shadows": false,
        "Transport Giant": false,
        Dauntless: true,
        "Doritos Crash Course 2": false,
        "Pokémon Duel": true,
        Battleborn: true,
        "Friday the 13th: The Game": false,
      });
    });

    it("only when they've shut down in every region they came out in", async () => {
      const { shutDown } = await shutDownByName([
        // Closed in Korea, but still running in Japan and everywhere else.
        game(1, "BanG Dream! Girls Band Party!", {
          game_modes: [1, 2],
          keywords: [2385],
          platforms: [android, ios],
          release_dates: [android, ios].flatMap((platform) => [
            release(platform, year(2017), FULL_RELEASE, JAPAN),
            release(platform, year(2018), FULL_RELEASE),
            offline(platform, year(2024), KOREA),
          ]),
        }),
        // Closed everywhere, which covers Japan too.
        game(2, "Shadowverse", {
          game_modes: [1, 2],
          keywords: [2385],
          release_dates: [
            release(pc, year(2016), FULL_RELEASE, JAPAN),
            release(pc, year(2016), FULL_RELEASE),
            offline(pc, NOW - 30 * DAY),
          ],
        }),
        // Shut down, then launched again.
        game(3, "SoulWorker", {
          game_modes: [1, 2, 3, 5],
          release_dates: [
            release(pc, year(2018), FULL_RELEASE),
            offline(pc, year(2021)),
            release(pc, year(2021) + 30 * DAY, FULL_RELEASE),
          ],
        }),
      ]);

      expect(shutDown).toEqual({
        "BanG Dream! Girls Band Party!": false,
        Shadowverse: true,
        SoulWorker: false,
      });
    });
  });

  it("builds the lists and the search ideas from one multiquery and one lookup, then caches them", async () => {
    const ranked = [
      game(11, "Roblox", { total_rating_count: 474 }),
      game(12, "Fortnite", { total_rating_count: 1038 }),
      game(13, "Some DLC", { game_type: 1, total_rating_count: 500 }),
      game(14, "Grand Theft Auto VI", { hypes: 1584 }),
      game(15, "Obscure Quiz", { total_rating_count: 40 }),
    ];
    const igdb = fakeIgdb((url) => {
      if (url === TOKEN_URL) return token();
      if (url === MULTIQUERY_URL) {
        return json([
          { name: "popular", result: [{ game_id: 12 }, { game_id: 13 }, { game_id: 11 }] },
          // Page visits, led by a page few players know.
          { name: "visits", result: [{ game_id: 15 }, { game_id: 14 }, { game_id: 12 }] },
          { name: "new", result: [game(21, "Fresh Release")] },
          { name: "upcoming", result: [] },
          {
            name: "classics",
            result: [game(31, "Old Favourite"), game(32, "Unplayable", { platforms: [] })],
          },
        ]);
      }
      // IGDB answers in its own order.
      return json(ranked);
    });
    const now = new Date("2026-12-13T12:00:00Z");

    const { shelves, trending } = await igdb.catalog.discover(now);
    expect(shelves.map((shelf) => [shelf.id, shelf.games.map((entry) => entry.name)])).toEqual([
      // In the popularity ranking's order, without the DLC. Empty lists are left out.
      ["popular", ["Fortnite", "Roblox"]],
      ["new", ["Fresh Release"]],
      ["classics", ["Old Favourite"]],
    ]);
    // In the visits ranking's order, without the games few players have rated or followed.
    expect(trending).toEqual([
      { id: "igdb:14", name: "Grand Theft Auto VI" },
      { id: "igdb:12", name: "Fortnite" },
    ]);
    const multiquery = igdb.calls.find((call) => call.url === MULTIQUERY_URL)?.body ?? "";
    expect(multiquery).toContain('query popularity_primitives "popular"');
    expect(multiquery).toContain("where popularity_type = 1;");
    expect(multiquery).toContain(`first_release_date > ${Math.floor(now.getTime() / 1000)}`);
    // Erotic games stay off the lists.
    expect(multiquery).toContain("themes != (42)");
    // Both rankings' games, in one lookup.
    expect(igdb.calls.find((call) => call.url === GAMES_URL)?.body).toContain(
      "where id = (12,13,11,15,14)",
    );

    await igdb.catalog.discover(now);
    expect(igdb.count(MULTIQUERY_URL)).toBe(1);
    expect(igdb.count(GAMES_URL)).toBe(1);
  });

  it("pages through a list, and through the popularity ranking", async () => {
    const igdb = fakeIgdb((url, call) => {
      if (url === TOKEN_URL) return token();
      if (url === POPULARITY_URL) {
        return json(Array.from({ length: 24 }, (_, index) => ({ game_id: 100 + index })));
      }
      if (call.body.includes("where id = ("))
        return json([game(101, "Second"), game(100, "First")]);
      // A short page is the end of the list.
      return json([game(41, "Upcoming One"), game(42, "No Platforms", { platforms: [] })]);
    });
    const now = new Date("2026-12-13T12:00:00Z");

    const popular = await igdb.catalog.browse("popular", 1, now);
    expect(popular.games.map((entry) => entry.name)).toEqual(["First", "Second"]);
    expect(popular.hasMore).toBe(true);
    expect(igdb.calls.find((call) => call.url === POPULARITY_URL)?.body).toContain(
      "limit 24; offset 24;",
    );

    const upcoming = await igdb.catalog.browse("upcoming", 0, now);
    expect(upcoming).toMatchObject({ games: [{ name: "Upcoming One" }], hasMore: false });
    expect(igdb.calls.at(-1)?.body).toContain("sort hypes desc; limit 24; offset 0;");

    await igdb.catalog.browse("upcoming", 0, now);
    expect(igdb.count(GAMES_URL)).toBe(2);
  });

  it("collects a game's trivia", async () => {
    const igdb = fakeIgdb((url) =>
      url === TOKEN_URL
        ? token()
        : json([
            {
              id: 135243,
              summary: " A co-op adventure for two. ",
              aggregated_rating: 89.6,
              aggregated_rating_count: 15,
              rating: 88.2,
              rating_count: 1200,
              involved_companies: [
                { company: { name: "Hazelight Studios" }, developer: true, publisher: false },
                { company: { name: "Electronic Arts" }, developer: false, publisher: true },
              ],
              game_engines: [{ name: "Unreal Engine 4" }],
              collections: [
                {
                  name: "It Takes Two",
                  games: [{ game_type: 0 }, { game_type: 3 }, { game_type: 0 }],
                },
              ],
              keywords: [
                { name: "the game awards - game of the year - winner" },
                { name: "the game awards - best game direction - nominee" },
                { name: "the game awards - best game direction - winner" },
                { name: "the game awards - best narrative - nominee" },
                { name: "the game awards - nominee" },
                { name: "You can pet the dog" },
                { name: "crowdfunding - kickstarter" },
              ],
              alternative_names: [
                { name: "Project Twin", comment: "Working title" },
                { name: "ITT", comment: "Acronym" },
                { name: "雙人成行", comment: "Chinese title - traditional" },
              ],
              language_supports: [{ language: 7 }, { language: 7 }, { language: 12 }],
              multiplayer_modes: [{ onlinemax: 2 }, {}],
              similar_games: [
                {
                  id: 1,
                  name: "A Way Out",
                  cover: { image_id: "co1" },
                  game_type: 0,
                  platforms: [6],
                },
                { id: 2, name: "Some Bundle", game_type: 3, platforms: [6] },
              ],
              artworks: [
                { image_id: "tall", width: 600, height: 800 },
                { image_id: "wide", width: 3840, height: 1240 },
              ],
            },
          ]),
    );

    const intel = await igdb.catalog.getIntel("igdb:135243");
    expect(intel).toEqual({
      id: "igdb:135243",
      summary: "A co-op adventure for two.",
      developers: ["Hazelight Studios"],
      publishers: ["Electronic Arts"],
      engines: ["Unreal Engine 4"],
      series: { name: "It Takes Two", games: 2 },
      criticScore: 90,
      criticReviews: 15,
      playerScore: 88,
      playerRatings: 1200,
      followers: 0,
      awards: [
        { award: "Game of the Year", won: true },
        { award: "Best Game Direction", won: true },
        { award: "Best Narrative", won: false },
      ],
      workingTitles: ["Project Twin"],
      nicknames: ["ITT"],
      languages: 2,
      perspectives: [],
      themes: [],
      maxPlayers: 2,
      crowdfunded: true,
      petTheDog: true,
      similar: [
        {
          id: "igdb:1",
          name: "A Way Out",
          coverUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg",
        },
      ],
      heroUrl: "https://images.igdb.com/igdb/image/upload/t_screenshot_big/wide.jpg",
    });
    expect(await igdb.catalog.getIntel("igdb:135243")).toEqual(intel);
    expect(igdb.count(GAMES_URL)).toBe(1);
    expect(await igdb.catalog.getIntel("sample:1")).toBeNull();
  });

  it("keeps user input from breaking out of the query", () => {
    expect(searchTerm('zelda"; fields *; limit 500')).toBe("zelda fields * limit 500");
    expect(searchTerm("  halo   infinite ")).toBe("halo infinite");
  });
});
