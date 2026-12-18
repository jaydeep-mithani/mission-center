import type {
  ApiErrorBody,
  CatalogGame,
  CatalogSearchDto,
  DeletedMissionDto,
  DiscoverDto,
  ShelfPageDto,
  MissionDto,
  MissionListDto,
  MissionResultDto,
  ProfileDto,
} from "@mission-complete/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApi, type Caller, type TestApi } from "./helpers";

let api: TestApi;

beforeAll(async () => {
  api = await createTestApi();
});

afterAll(async () => {
  await api.close();
});

const kinds = (result: MissionResultDto) => result.rewards.awards.map((award) => award.kind);
const achievementIds = (result: MissionResultDto) =>
  result.rewards.achievements.map((achievement) => achievement.id);

async function addMission(call: Caller, body: Record<string, unknown>) {
  const response = await call<MissionResultDto>("POST", "/api/me/missions", body);
  expect(response.status).toBe(201);
  return response.body;
}

async function debrief(call: Caller, mission: MissionDto, body: Record<string, unknown>) {
  const response = await call<MissionResultDto>(
    "POST",
    `/api/me/missions/${mission.id}/debriefs`,
    body,
  );
  expect(response.status).toBe(200);
  return response.body;
}

describe("health and catalog", () => {
  it("reports health and the catalog in use", async () => {
    const response = await api.anonymous("GET", "/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      catalog: "sample",
      signIn: [],
      email: true,
      turnstileSiteKey: null,
    });
  });

  it("searches the catalog", async () => {
    const response = await api.anonymous<CatalogSearchDto>("GET", "/api/catalog/search?q=zelda");
    expect(response.status).toBe(200);
    expect(response.body.results.map((game) => game.name)).toEqual([
      "The Legend of Zelda: Tears of the Kingdom",
      "The Legend of Zelda: Breath of the Wild",
    ]);
  });

  it("asks for a longer search", async () => {
    const response = await api.anonymous<ApiErrorBody>("GET", "/api/catalog/search?q=z");
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "invalid_request",
      message: "Type at least 2 characters.",
    });
  });

  it("looks up a game, with its platforms grouped by family", async () => {
    const response = await api.anonymous<CatalogGame>("GET", "/api/catalog/games/sample:1");
    expect(response.status).toBe(200);
    expect(response.body.name).toBe("The Witcher 3: Wild Hunt");
    expect(response.body.platforms.map((platform) => platform.family)).toEqual([
      "pc",
      "playstation",
      "playstation",
      "xbox",
      "xbox",
      "nintendo",
    ]);
  });

  it("lists games to browse, leaving out empty lists", async () => {
    const response = await api.anonymous<DiscoverDto>("GET", "/api/catalog/discover");
    expect(response.status).toBe(200);
    expect(response.body.source).toBe("sample");
    expect(response.body.shelves.map((shelf) => shelf.id)).toEqual(["popular", "new", "classics"]);
    expect(response.body.shelves[0]?.games[0]?.name).toBe("Fortnite");
    // The sample can't tell what players look up, so the app keeps its own search ideas.
    expect(response.body.trending).toEqual([]);
  });

  it("pages through a list, and refuses lists and pages that don't exist", async () => {
    const response = await api.anonymous<ShelfPageDto>("GET", "/api/catalog/discover/popular");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ source: "sample", shelf: "popular", hasMore: false });
    expect(response.body.games[0]?.name).toBe("Fortnite");
    const next = await api.anonymous<ShelfPageDto>("GET", "/api/catalog/discover/popular?page=1");
    expect(next.body.games).toEqual([]);
    expect((await api.anonymous("GET", "/api/catalog/discover/trending")).status).toBe(400);
    expect((await api.anonymous("GET", "/api/catalog/discover/new?page=10")).status).toBe(400);
    expect((await api.anonymous("GET", "/api/catalog/discover/new?page=-1")).status).toBe(400);
  });

  it("has no trivia in the sample catalog", async () => {
    const response = await api.anonymous("GET", "/api/catalog/games/sample:1/intel");
    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    expect((await api.anonymous("GET", "/api/catalog/games/nonsense/intel")).status).toBe(400);
  });

  it("answers 404 for games the catalog doesn't have", async () => {
    expect((await api.anonymous("GET", "/api/catalog/games/sample:999")).status).toBe(404);
    expect((await api.anonymous("GET", "/api/catalog/games/nonsense")).status).toBe(400);
    expect((await api.anonymous("GET", "/api/nothing-here")).status).toBe(404);
  });
});

describe("players", () => {
  it("must be signed in", async () => {
    const response = await api.anonymous<ApiErrorBody>("GET", "/api/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("signed_out");
  });

  it("start at level 1 with something to aim for", async () => {
    const response = await api.as("rookie")<ProfileDto>("GET", "/api/me");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      callsign: "Guest",
      level: { level: 1, xp: 0, rank: { title: "Recruit" } },
      stats: { missions: 0, owned: 0 },
      achievements: [],
    });
    expect(response.body.next.map((achievement) => achievement.id)).toEqual([
      "first-contact",
      "boots-on-the-ground",
      "first-report",
    ]);
  });

  it("can't see or change each other's missions", async () => {
    const { mission } = await addMission(api.as("alpha"), { gameId: "sample:11", platformId: 130 });
    const bravo = api.as("bravo");
    const path = `/api/me/missions/${mission.id}`;
    expect((await bravo("POST", `${path}/debriefs`, { progress: 50 })).status).toBe(404);
    expect((await bravo("DELETE", path)).status).toBe(404);
    expect((await bravo<MissionListDto>("GET", "/api/me/missions")).body.missions).toEqual([]);
  });
});

describe("adding missions", () => {
  it("pays XP and awards First Contact for the first game", async () => {
    const result = await addMission(api.as("ace"), { gameId: "sample:1", platformId: 6 });
    expect(result.mission).toMatchObject({
      status: "backlog",
      progress: 0,
      favourite: false,
      platform: { id: 6, name: "PC (Microsoft Windows)", family: "pc" },
      game: { id: "sample:1", name: "The Witcher 3: Wild Hunt" },
    });
    expect(result.rewards.awards).toEqual([
      { kind: "mission_acquired", amount: 10, label: "Mission acquired" },
    ]);
    expect(achievementIds(result)).toEqual(["first-contact"]);
    expect(result.rewards.xpGained).toBe(35);
    expect(result.rewards.after.xp).toBe(35);
  });

  it("refuses the same game on the same platform twice", async () => {
    const call = api.as("double");
    await addMission(call, { gameId: "sample:1", platformId: 6 });
    const response = await call<ApiErrorBody>("POST", "/api/me/missions", {
      gameId: "sample:1",
      platformId: 6,
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("already_tracked");
    // The same game on another platform is a separate copy.
    await addMission(call, { gameId: "sample:1", platformId: 130 });
  });

  it("refuses platforms the game isn't on, and games the catalog doesn't have", async () => {
    const call = api.as("picky");
    const wrongPlatform = await call<ApiErrorBody>("POST", "/api/me/missions", {
      gameId: "sample:9",
      platformId: 6,
    });
    expect(wrongPlatform.status).toBe(422);
    expect(wrongPlatform.body.error.message).toBe(
      "Super Mario Odyssey isn't listed on that platform.",
    );
    const unknownGame = await call("POST", "/api/me/missions", { gameId: "igdb:1", platformId: 6 });
    expect(unknownGame.status).toBe(404);
  });

  it("validates the request", async () => {
    const call = api.as("sloppy");
    const response = await call<ApiErrorBody>("POST", "/api/me/missions", {
      gameId: "sample:1",
      platformId: 6,
      progress: 150,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.issues?.[0]?.path).toBe("progress");
    const malformed = await call<ApiErrorBody>("POST", "/api/me/missions", "{not json");
    expect(malformed.status).toBe(400);
  });
});

describe("debriefs", () => {
  it("pay for new progress, once a day for reporting, and never twice for the same ground", async () => {
    const call = api.as("grinder");
    const { mission } = await addMission(call, { gameId: "sample:5", platformId: 6 });

    const first = await debrief(call, mission, { progress: 30 });
    expect(first.rewards.awards).toEqual([
      { kind: "mission_started", amount: 20, label: "Mission started" },
      { kind: "progress", amount: 30, label: "+30% progress" },
      { kind: "debrief", amount: 5, label: "Debrief filed" },
    ]);
    expect(achievementIds(first)).toEqual(["boots-on-the-ground", "first-report"]);
    expect(first.rewards.before.level).toBe(1);
    expect(first.rewards.after).toMatchObject({ xp: 140, level: 2 });
    expect(first.mission).toMatchObject({ status: "active", progress: 30, maxProgress: 30 });

    const second = await debrief(call, mission, { progress: 50 });
    expect(kinds(second)).toEqual(["progress"]);
    expect(second.rewards.xpGained).toBe(20);

    const backwards = await debrief(call, mission, { progress: 40 });
    expect(backwards.rewards.xpGained).toBe(0);
    expect(backwards.mission).toMatchObject({ progress: 40, maxProgress: 50 });

    api.setNow("2026-12-10T12:00:00Z");
    const nextDay = await debrief(call, mission, { progress: 60 });
    expect(kinds(nextDay)).toEqual(["progress", "debrief"]);
    expect(nextDay.rewards.xpGained).toBe(15);
    api.setNow("2026-12-09T12:00:00Z");

    const profile = await call<ProfileDto>("GET", "/api/me");
    expect(profile.body.level.xp).toBe(175);
    expect(profile.body.stats.debriefs).toBe(4);
    expect(profile.body.recentXp[0]).toMatchObject({ kind: "debrief", gameName: "Celeste" });
  });

  it("pay for finishing a game, with a bonus for long ones, and only once", async () => {
    const call = api.as("finisher");
    const { mission } = await addMission(call, {
      gameId: "sample:2",
      platformId: 167,
      status: "active",
      progress: 10,
    });

    const finished = await debrief(call, mission, { status: "accomplished", hoursPlayed: 61.5 });
    // Finishing moves progress up to the game's finish threshold: its story is 25% of 100%.
    expect(finished.mission).toMatchObject({ status: "accomplished", progress: 25 });
    expect(finished.rewards.awards).toEqual([
      { kind: "progress", amount: 15, label: "+15% progress" },
      { kind: "accomplished", amount: 100, label: "Mission complete" },
      { kind: "long_haul", amount: 150, label: "Long haul: a 55-hour game" },
      { kind: "debrief", amount: 5, label: "Debrief filed" },
    ]);
    expect(achievementIds(finished)).toEqual([
      "mission-accomplished",
      "warm-up",
      "tour-of-duty",
      "marathon",
      "party-leader",
      "first-report",
    ]);
    expect(finished.rewards.after).toMatchObject({ level: 4, rank: { title: "Cadet" } });
    expect(finished.mission.accomplishedAt).not.toBeNull();

    await debrief(call, mission, { status: "active" });
    const again = await debrief(call, mission, { status: "accomplished" });
    expect(again.rewards.xpGained).toBe(0);

    const belowThreshold = await debrief(call, mission, { progress: 5 });
    expect(belowThreshold.mission.progress).toBe(25);

    const platinum = await debrief(call, mission, { progress: 100 });
    expect(platinum.mission).toMatchObject({ status: "platinum", progress: 100 });
    expect(kinds(platinum)).toEqual(["progress", "platinum"]);
    expect(achievementIds(platinum)).toEqual(["perfectionist"]);
  });

  it("add finished games at their finish threshold, and platinum ones at 100%", async () => {
    const call = api.as("historian");
    const finished = await addMission(call, {
      gameId: "sample:2",
      platformId: 6,
      status: "accomplished",
    });
    expect(finished.mission).toMatchObject({ status: "accomplished", progress: 25 });

    const platinum = await addMission(call, {
      gameId: "sample:1",
      platformId: 6,
      status: "platinum",
    });
    expect(platinum.mission).toMatchObject({ status: "platinum", progress: 100 });
    // Games added as already done pay for service history, and don't count toward Perfectionist.
    expect(kinds(platinum)).toEqual(["mission_acquired", "service_history"]);
    expect(achievementIds(platinum)).not.toContain("perfectionist");
  });

  it("close cold cases for games that waited over a year", async () => {
    const call = api.as("archivist");
    api.setNow("2025-06-01T12:00:00Z");
    const { mission } = await addMission(call, { gameId: "sample:6", platformId: 6 });
    api.setNow("2026-12-09T12:00:00Z");

    const result = await debrief(call, mission, { status: "accomplished" });
    expect(kinds(result)).toEqual([
      "mission_started",
      "progress",
      "accomplished",
      "cold_case",
      "debrief",
    ]);
    expect(achievementIds(result)).toEqual([
      "boots-on-the-ground",
      "mission-accomplished",
      "cold-case",
      "leap-of-faith",
      "indie-spirit",
      "first-report",
    ]);
  });

  it("turn a wishlist target into an owned game, and don't go back", async () => {
    const call = api.as("collector");
    const added = await addMission(call, {
      gameId: "sample:40",
      platformId: 39,
      status: "wishlist",
    });
    expect(added.rewards.awards).toEqual([
      { kind: "target_marked", amount: 5, label: "Target marked" },
    ]);
    expect(added.mission.acquiredAt).toBeNull();

    const bought = await debrief(call, added.mission, { status: "backlog", format: "digital" });
    expect(kinds(bought)).toEqual(["target_acquired", "debrief"]);
    expect(achievementIds(bought)).toEqual(["target-acquired", "first-report"]);
    expect(bought.mission).toMatchObject({ status: "backlog", format: "digital" });
    expect(bought.mission.acquiredAt).not.toBeNull();

    const back = await call<ApiErrorBody>("POST", `/api/me/missions/${added.mission.id}/debriefs`, {
      status: "wishlist",
    });
    expect(back.status).toBe(422);
  });

  it("reward shelving a game instead of punishing it", async () => {
    const call = api.as("realist");
    const { mission } = await addMission(call, {
      gameId: "sample:3",
      platformId: 130,
      status: "active",
      progress: 20,
    });
    const result = await debrief(call, mission, { status: "shelved" });
    expect(kinds(result)).toEqual(["tactical_retreat", "debrief"]);
    expect(achievementIds(result)).toEqual(["tactical-retreat", "first-report"]);
  });

  it("star and rate games without counting them as debriefs", async () => {
    const call = api.as("fan");
    const { mission } = await addMission(call, { gameId: "sample:9", platformId: 130 });

    const starred = await debrief(call, mission, { favourite: true });
    expect(starred.mission.favourite).toBe(true);
    expect(starred.rewards.awards).toEqual([]);
    expect(achievementIds(starred)).toEqual(["first-star"]);

    await debrief(call, mission, { favourite: false });
    await debrief(call, mission, { favourite: true });
    await debrief(call, mission, { rating: 5 });
    const profile = await call<ProfileDto>("GET", "/api/me");
    expect(profile.body.stats).toMatchObject({ favourites: 1, rated: 1, debriefs: 0 });
  });

  it("add a game straight to the Hall of Fame", async () => {
    const result = await addMission(api.as("devotee"), {
      gameId: "sample:7",
      platformId: 130,
      favourite: true,
    });
    expect(result.mission.favourite).toBe(true);
    expect(achievementIds(result)).toEqual(["first-contact", "first-star"]);
  });

  it("award Weekend Ops for a Saturday and Sunday in the player's own time zone", async () => {
    for (const [player, timeZone, expected] of [
      ["weekender-india", "Asia/Kolkata", true],
      ["weekender-utc", "UTC", false],
    ] as const) {
      const call = api.as(player, timeZone);
      api.setNow("2026-12-12T06:00:00Z");
      const { mission } = await addMission(call, {
        gameId: "sample:7",
        platformId: 130,
        status: "active",
        progress: 5,
      });
      await debrief(call, mission, { progress: 10 });
      // 20:00 on Saturday in UTC is 01:30 on Sunday in India.
      api.setNow("2026-12-12T20:00:00Z");
      const sunday = await debrief(call, mission, { progress: 20 });
      expect(achievementIds(sunday).includes("weekend-ops")).toBe(expected);
    }
    api.setNow("2026-12-09T12:00:00Z");
  });

  it("need something to report, and a real mission id", async () => {
    const call = api.as("quiet");
    const { mission } = await addMission(call, { gameId: "sample:12", platformId: 130 });
    const empty = await call<ApiErrorBody>("POST", `/api/me/missions/${mission.id}/debriefs`, {});
    expect(empty.status).toBe(400);
    expect(empty.body.error.message).toBe("There's nothing to report.");
    const badId = await call<ApiErrorBody>("POST", "/api/me/missions/not-an-id/debriefs", {
      progress: 10,
    });
    expect(badId.status).toBe(400);
    expect(badId.body.error.message).toBe("That isn't a mission id.");
  });
});

describe("endless games", () => {
  it("log hours instead of progress, with a ribbon at each milestone", async () => {
    const call = api.as("squad");
    // Fortnite never ends, by the catalog's guess.
    const added = await addMission(call, { gameId: "sample:32", platformId: 6, status: "active" });
    expect(added.mission).toMatchObject({ status: "active", endless: true, progress: 0 });
    expect(achievementIds(added)).toContain("drop-zone");

    const first = await debrief(call, added.mission, { hoursPlayed: 12 });
    expect(first.rewards.awards).toEqual([
      { kind: "ribbon", amount: 20, label: "Service ribbon: 10 hours" },
      { kind: "debrief", amount: 5, label: "Debrief filed" },
    ]);
    // Taking hours back and adding them again doesn't pay twice.
    const lower = await debrief(call, added.mission, { hoursPlayed: 8 });
    expect(lower.rewards.awards).toEqual([]);
    expect(lower.mission).toMatchObject({ hoursPlayed: 8, maxHoursPlayed: 12 });
    const more = await debrief(call, added.mission, { hoursPlayed: 30 });
    expect(more.rewards.awards).toEqual([
      { kind: "ribbon", amount: 30, label: "Service ribbon: 25 hours" },
    ]);
    expect(achievementIds(more)).toContain("regular");

    const profile = await call<ProfileDto>("GET", "/api/me");
    expect(profile.body.stats).toMatchObject({
      endlessGames: 1,
      endlessStarted: 1,
      endlessHours: 30,
    });
  });

  it("can't be finished, unless the player says the game ends", async () => {
    const call = api.as("completionist");
    const { mission } = await addMission(call, { gameId: "sample:32", platformId: 6 });
    for (const body of [{ status: "accomplished" }, { status: "platinum" }]) {
      const refused = await call<ApiErrorBody>(
        "POST",
        `/api/me/missions/${mission.id}/debriefs`,
        body,
      );
      expect(refused.status).toBe(422);
      expect(refused.body.error).toEqual({
        code: "endless_game",
        message:
          "Fortnite is tracked as an endless game, so there's no finish to reach. Log your hours instead.",
      });
    }
    const asNew = await call<ApiErrorBody>("POST", "/api/me/missions", {
      gameId: "sample:32",
      platformId: 130,
      status: "accomplished",
    });
    expect(asNew.status).toBe(422);

    const ends = await debrief(call, mission, { endless: false, status: "accomplished" });
    expect(ends.mission).toMatchObject({ endless: false, status: "accomplished" });
    // Back to endless: a finished game becomes one in the rotation.
    const rotation = await debrief(call, mission, { endless: true });
    expect(rotation.mission).toMatchObject({ endless: true, status: "active", progress: 0 });
    expect(rotation.mission.accomplishedAt).not.toBeNull();
  });

  it("are the player's call when adding a game", async () => {
    const call = api.as("decider");
    const minecraft = await addMission(call, { gameId: "sample:22", platformId: 6, endless: true });
    expect(minecraft.mission.endless).toBe(true);
    const rocketLeague = await addMission(call, {
      gameId: "sample:33",
      platformId: 6,
      endless: false,
      status: "accomplished",
    });
    expect(rocketLeague.mission).toMatchObject({ endless: false, status: "accomplished" });
  });
});

describe("shut-down games", () => {
  it("can still be tracked, and say so in the hangar", async () => {
    const call = api.as("last-player");
    const { mission } = await addMission(call, {
      gameId: "sample:902",
      platformId: 6,
      status: "shelved",
    });
    expect(mission.game.shutDown).toBe(true);
    const list = await call<MissionListDto>("GET", "/api/me/missions");
    expect(list.body.missions.map((saved) => saved.game.shutDown)).toEqual([true]);

    const { mission: other } = await addMission(call, { gameId: "sample:2", platformId: 6 });
    expect(other.game.shutDown).toBe(false);
  });

  it("get the skull when their servers shut down after they were added", async () => {
    const call = api.as("regular");
    await addMission(call, { gameId: "sample:903", platformId: 6, status: "active" });
    const hangar = async () => {
      const { body } = await call<MissionListDto>("GET", "/api/me/missions");
      return body.missions.map(({ game }) => game.shutDown);
    };
    api.catalog.change("sample:903", { shutDown: true });
    const lookups = api.catalog.refreshes.length;

    // The saved copy is trusted for a week, so the catalog isn't asked.
    api.setNow("2026-12-15T12:00:00Z");
    expect(await hangar()).toEqual([false]);
    expect(api.catalog.refreshes).toHaveLength(lookups);

    // After that the hangar shows the saved copy and refreshes it, for the next load.
    api.setNow("2026-12-16T12:00:00Z");
    expect(await hangar()).toEqual([false]);
    expect(api.catalog.refreshes.slice(lookups)).toEqual([["sample:903"]]);
    expect(await hangar()).toEqual([true]);
    expect(api.catalog.refreshes).toHaveLength(lookups + 1);
    api.setNow("2026-12-09T12:00:00Z");
  });
});

describe("unreleased games", () => {
  it("can only be targets or pre-orders", async () => {
    const call = api.as("early-bird");
    for (const body of [{ status: "accomplished" }, { status: "active" }, { progress: 10 }]) {
      const refused = await call<ApiErrorBody>("POST", "/api/me/missions", {
        gameId: "sample:900",
        platformId: 6,
        ...body,
      });
      expect(refused.status).toBe(422);
      expect(refused.body.error).toEqual({
        code: "not_released",
        message:
          "Untitled Sequel isn't out yet (it's due 2028). Track it as a target or a pre-order for now.",
      });
    }

    const { mission } = await addMission(call, {
      gameId: "sample:900",
      platformId: 6,
      status: "wishlist",
    });
    expect(mission.game).toMatchObject({ releaseDate: "2028-12-31", releasePrecision: "year" });
    const preOrder = await debrief(call, mission, { status: "backlog", format: "digital" });
    expect(preOrder.mission.status).toBe("backlog");
    const early = await call<ApiErrorBody>("POST", `/api/me/missions/${mission.id}/debriefs`, {
      status: "accomplished",
    });
    expect(early.status).toBe(422);

    // Once it's out, it plays like any other game.
    api.setNow("2029-01-01T12:00:00Z");
    const launch = await debrief(call, mission, { status: "active", progress: 5 });
    expect(launch.mission).toMatchObject({ status: "active", progress: 5 });
    api.setNow("2026-12-09T12:00:00Z");
  });

  it("check the catalog for a new date before starting", async () => {
    const call = api.as("insider");
    const { mission } = await addMission(call, {
      gameId: "sample:901",
      platformId: 6,
      status: "backlog",
    });
    // It came out early, but the saved copy is from today: the catalog isn't asked again yet.
    api.catalog.change("sample:901", { releaseDate: "2026-12-08", releasePrecision: "day" });
    const refused = await call<ApiErrorBody>("POST", `/api/me/missions/${mission.id}/debriefs`, {
      status: "active",
    });
    expect(refused.body.error.message).toBe(
      "Shadow Drop isn't out yet (it's due Mar 2027). Track it as a target or a pre-order for now.",
    );

    api.setNow("2026-12-10T13:00:00Z");
    const started = await debrief(call, mission, { status: "active" });
    expect(started.mission.game).toMatchObject({
      releaseDate: "2026-12-08",
      releasePrecision: "day",
    });
    api.setNow("2026-12-09T12:00:00Z");
  });
});

describe("activity", () => {
  it("adds up XP and debriefs for each of the last 12 weeks, in the player's time zone", async () => {
    for (const [player, timeZone, week] of [
      ["night-owl-india", "Asia/Kolkata", "2026-12-07"],
      ["night-owl-utc", "UTC", "2026-11-30"],
    ] as const) {
      const call = api.as(player, timeZone);
      // A Wednesday, two weeks back.
      api.setNow("2026-11-25T12:00:00Z");
      const added = await addMission(call, { gameId: "sample:4", platformId: 6 });
      // 20:00 on Sunday in UTC is 01:30 on Monday in India: a new week there.
      api.setNow("2026-12-06T20:00:00Z");
      const played = await debrief(call, added.mission, { progress: 10 });
      api.setNow("2026-12-09T12:00:00Z");

      const { body } = await call<ProfileDto>("GET", "/api/me");
      expect(body.activity).toHaveLength(12);
      expect(body.activity[0]?.week).toBe("2026-09-21");
      expect(body.activity.filter((entry) => entry.xp > 0)).toEqual([
        { week: "2026-11-23", xp: added.rewards.xpGained, debriefs: 0 },
        { week, xp: played.rewards.xpGained, debriefs: 1 },
      ]);
    }
  });
});

describe("removing missions", () => {
  it("removes the mission's XP but keeps achievements", async () => {
    const call = api.as("tidy");
    await addMission(call, { gameId: "sample:1", platformId: 6 });
    const { mission } = await addMission(call, { gameId: "sample:4", platformId: 6 });

    const removed = await call<DeletedMissionDto>("DELETE", `/api/me/missions/${mission.id}`);
    expect(removed.status).toBe(200);
    expect(removed.body.level.xp).toBe(35);
    expect((await call("DELETE", `/api/me/missions/${mission.id}`)).status).toBe(404);

    const profile = await call<ProfileDto>("GET", "/api/me");
    expect(profile.body.achievements.map((achievement) => achievement.id)).toEqual([
      "first-contact",
    ]);
    const list = await call<MissionListDto>("GET", "/api/me/missions");
    expect(list.body.missions.map((entry) => entry.game.name)).toEqual([
      "The Witcher 3: Wild Hunt",
    ]);
  });
});
