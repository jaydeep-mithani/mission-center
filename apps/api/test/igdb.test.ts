import { describe, expect, it } from "vitest";
import { IgdbCatalog, searchTerm } from "../src/catalog/igdb";
import { CatalogUnavailableError } from "../src/catalog/provider";

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";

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
  game_type: { type: "Main Game" },
};

const expansion = {
  id: 12503,
  name: "The Witcher 3: Wild Hunt - Blood and Wine",
  game_type: { type: "Expansion" },
};

interface Call {
  url: string;
  body: string;
  headers: Record<string, string>;
}

/** A stand-in for Twitch and IGDB that records every request. */
function fakeIgdb(handle: (url: string, call: Call) => Response) {
  const calls: Call[] = [];
  const catalog = new IgdbCatalog({
    clientId: "client-id",
    clientSecret: "client-secret",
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
      /^search "witcher 3"; fields .+; where version_parent = null;/,
    );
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
    expect(igdb.count("https://api.igdb.com/v4/games")).toBe(2);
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

  it("looks up a game with its time to beat", async () => {
    const igdb = fakeIgdb((url) => {
      if (url === TOKEN_URL) return json({ access_token: "token-1", expires_in: 5_000_000 });
      if (url.endsWith("/game_time_to_beats")) return json([{ game_id: 1942, normally: 185_400 }]);
      return json([witcher]);
    });

    const game = await igdb.catalog.getGame("igdb:1942");
    expect(game?.timeToBeatHours).toBe(51.5);
    expect(await igdb.catalog.getGame("sample:1")).toBeNull();
    expect(await igdb.catalog.getGame("igdb:1942")).toEqual(game);
    expect(igdb.count("https://api.igdb.com/v4/games")).toBe(1);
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

  it("keeps user input from breaking out of the query", () => {
    expect(searchTerm('zelda"; fields *; limit 500')).toBe("zelda fields * limit 500");
    expect(searchTerm("  halo   infinite ")).toBe("halo infinite");
  });
});
