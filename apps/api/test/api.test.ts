import type {
  ApiErrorBody,
  CatalogGame,
  CatalogSearchDto,
  DeletedMissionDto,
  MissionDto,
  MissionListDto,
  MissionResultDto,
  ProfileDto,
} from "@mission-center/core";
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
const medalIds = (result: MissionResultDto) => result.rewards.medals.map((medal) => medal.id);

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
    expect(response).toEqual({ status: 200, body: { ok: true, catalog: "sample" } });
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
      callsign: "Pilot rookie",
      level: { level: 1, xp: 0, rank: { title: "Recruit" } },
      stats: { missions: 0, owned: 0 },
      medals: [],
    });
    expect(response.body.objectives[0]?.medalId).toBe("first-contact");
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
      platform: { id: 6, name: "PC (Microsoft Windows)", family: "pc" },
      game: { id: "sample:1", name: "The Witcher 3: Wild Hunt" },
    });
    expect(result.rewards.awards).toEqual([
      { kind: "mission_acquired", amount: 10, label: "Mission acquired" },
    ]);
    expect(medalIds(result)).toEqual(["first-contact"]);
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
    expect(medalIds(first)).toEqual(["boots-on-the-ground"]);
    expect(first.rewards.before.level).toBe(1);
    expect(first.rewards.after).toMatchObject({ xp: 115, level: 2 });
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
    expect(profile.body.level.xp).toBe(150);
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
    expect(finished.rewards.awards).toEqual([
      { kind: "accomplished", amount: 100, label: "Mission accomplished" },
      { kind: "long_haul", amount: 150, label: "Long haul: a 55-hour game" },
      { kind: "debrief", amount: 5, label: "Debrief filed" },
    ]);
    expect(medalIds(finished)).toEqual(["mission-accomplished"]);
    expect(finished.rewards.after).toMatchObject({ level: 3, rank: { title: "Cadet" } });
    expect(finished.mission.accomplishedAt).not.toBeNull();

    await debrief(call, mission, { status: "active" });
    const again = await debrief(call, mission, { status: "accomplished" });
    expect(again.rewards.xpGained).toBe(0);

    const mastered = await debrief(call, mission, { progress: 100 });
    expect(kinds(mastered)).toEqual(["progress", "mastered"]);
    expect(medalIds(mastered)).toEqual(["perfectionist"]);
  });

  it("close cold cases for games that waited over a year", async () => {
    const call = api.as("archivist");
    api.setNow("2025-06-01T12:00:00Z");
    const { mission } = await addMission(call, { gameId: "sample:6", platformId: 6 });
    api.setNow("2026-12-09T12:00:00Z");

    const result = await debrief(call, mission, { status: "accomplished" });
    expect(kinds(result)).toEqual(["mission_started", "accomplished", "cold_case", "debrief"]);
    expect(medalIds(result)).toEqual(["boots-on-the-ground", "mission-accomplished", "cold-case"]);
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
    expect(medalIds(bought)).toEqual(["target-acquired"]);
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
    expect(medalIds(result)).toEqual(["tactical-retreat"]);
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
      expect(medalIds(sunday).includes("weekend-ops")).toBe(expected);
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

describe("removing missions", () => {
  it("removes the mission's XP but keeps medals", async () => {
    const call = api.as("tidy");
    await addMission(call, { gameId: "sample:1", platformId: 6 });
    const { mission } = await addMission(call, { gameId: "sample:4", platformId: 6 });

    const removed = await call<DeletedMissionDto>("DELETE", `/api/me/missions/${mission.id}`);
    expect(removed.status).toBe(200);
    expect(removed.body.level.xp).toBe(35);
    expect((await call("DELETE", `/api/me/missions/${mission.id}`)).status).toBe(404);

    const profile = await call<ProfileDto>("GET", "/api/me");
    expect(profile.body.medals.map((medal) => medal.id)).toEqual(["first-contact"]);
    const list = await call<MissionListDto>("GET", "/api/me/missions");
    expect(list.body.missions.map((entry) => entry.game.name)).toEqual([
      "The Witcher 3: Wild Hunt",
    ]);
  });
});
