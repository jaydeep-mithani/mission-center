import type { MissionDto } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import {
  backlogToClear,
  collectionSplit,
  finishRate,
  genreSplit,
  lifetimePlaytime,
  platformSplit,
} from "../src/lib/dashboard";

const NOW = new Date("2026-12-13T12:00:00Z");

type Overrides = Partial<Omit<MissionDto, "game" | "platform">> & {
  game?: Partial<MissionDto["game"]>;
  platform?: MissionDto["platform"];
};

let next = 0;
function mission(name: string, overrides: Overrides = {}): MissionDto {
  next += 1;
  const { game, platform, ...rest } = overrides;
  return {
    id: `mission-${next}`,
    game: {
      id: `sample:${name}`,
      source: "sample",
      name,
      coverUrl: null,
      releaseYear: 2020,
      timeToBeatHours: null,
      mainStoryHours: null,
      completionistHours: null,
      genres: [],
      releaseDate: "2020-12-31",
      releasePrecision: "year",
      shutDown: false,
      ...game,
    },
    platform: platform ?? { id: 6, name: "PC (Microsoft Windows)", family: "pc" },
    format: null,
    status: "backlog",
    endless: false,
    progress: 0,
    maxProgress: 0,
    hoursPlayed: null,
    maxHoursPlayed: 0,
    rating: null,
    favourite: false,
    claimed: [],
    acquiredAt: "2026-01-01T00:00:00Z",
    startedAt: null,
    accomplishedAt: null,
    lastDebriefRewardAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...rest,
  };
}

const UNRELEASED = { releaseDate: "2028-12-31", releasePrecision: "year" } as const;
const FINISHED = { status: "accomplished", accomplishedAt: "2026-06-01T00:00:00Z" } as const;
const SWITCH = { id: 130, name: "Nintendo Switch", family: "nintendo" } as const;

describe("collectionSplit", () => {
  it("counts every status in the order games move through them, empty ones too", () => {
    const split = collectionSplit([
      mission("A", { status: "wishlist" }),
      mission("B", { status: "active" }),
      mission("C", { status: "active" }),
    ]);
    expect(split).toEqual([
      { status: "wishlist", count: 1 },
      { status: "backlog", count: 0 },
      { status: "active", count: 2 },
      { status: "shelved", count: 0 },
      { status: "accomplished", count: 0 },
      { status: "platinum", count: 0 },
    ]);
  });
});

describe("lifetimePlaytime", () => {
  it("counts logged hours, and estimates the rest from progress or a finish", () => {
    const playtime = lifetimePlaytime([
      mission("Logged", { status: "active", hoursPlayed: 12.5, progress: 50 }),
      // 40% of a 50 hour 100% run.
      mission("Progress", { status: "active", progress: 40, game: { completionistHours: 50 } }),
      mission("Finished", { ...FINISHED, game: { timeToBeatHours: 8 } }),
      mission("Unknown", { status: "active", progress: 30 }),
      mission("Target", { status: "wishlist", game: { timeToBeatHours: 20 } }),
      mission("Endless", { status: "active", endless: true, game: { completionistHours: 99 } }),
    ]);
    expect(playtime.games.map((game) => [game.name, game.hours])).toEqual([
      ["Progress", 20],
      ["Logged", 12.5],
      ["Finished", 8],
    ]);
    expect(playtime).toMatchObject({ logged: 12.5, estimated: 28, total: 40.5 });
  });

  it("counts a game on two platforms once, adding up its hours", () => {
    const playtime = lifetimePlaytime([
      mission("Hades", { status: "active", hoursPlayed: 10 }),
      mission("Hades", { status: "accomplished", hoursPlayed: 5.25, platform: SWITCH }),
    ]);
    expect(playtime.games).toEqual([
      { id: "sample:Hades", name: "Hades", logged: 15.3, estimated: 0, hours: 15.3 },
    ]);
  });

  it("counts an endless game's logged hours", () => {
    const playtime = lifetimePlaytime([
      mission("Fortnite", { status: "active", endless: true, hoursPlayed: 300 }),
    ]);
    expect(playtime.total).toBe(300);
  });
});

describe("backlogToClear", () => {
  it("adds up briefed games that are out and can be finished", () => {
    const backlog = backlogToClear(
      [
        mission("Short", { game: { timeToBeatHours: 6 } }),
        mission("Story", { game: { mainStoryHours: 20.4 } }),
        mission("Unknown"),
        mission("Pre-order", { game: { ...UNRELEASED, timeToBeatHours: 30 } }),
        mission("Endless", { endless: true }),
        mission("Playing", { status: "active", game: { timeToBeatHours: 40 } }),
      ],
      NOW,
    );
    expect(backlog).toEqual({ games: 3, hours: 26, unknown: 1 });
  });
});

describe("finishRate", () => {
  it("counts owned games that can be finished, and keeps a replay finished", () => {
    const rate = finishRate(
      [
        mission("Done", FINISHED),
        mission("Replay", { status: "active", accomplishedAt: "2025-01-01T00:00:00Z" }),
        mission("Playing", { status: "active" }),
        mission("Target", { status: "wishlist" }),
        mission("Pre-order", { game: UNRELEASED }),
        mission("Endless", { status: "active", endless: true }),
      ],
      NOW,
    );
    expect(rate).toEqual({ finished: 2, finishable: 3 });
  });
});

describe("platform and genre splits", () => {
  it("counts owned games, most first, with ties by name", () => {
    const missions = [
      mission("A", { status: "active", game: { genres: ["Shooter", "Role-playing (RPG)"] } }),
      mission("A", {
        status: "active",
        platform: SWITCH,
        game: { genres: ["Shooter", "Role-playing (RPG)"] },
      }),
      mission("B", { platform: SWITCH, game: { genres: ["Shooter", "Indie"] } }),
      mission("C", { status: "wishlist", platform: SWITCH, game: { genres: ["Puzzle"] } }),
    ];
    expect(platformSplit(missions).map((entry) => [entry.label, entry.count])).toEqual([
      ["Nintendo", 2],
      ["PC", 1],
    ]);
    expect(genreSplit(missions).map((entry) => [entry.label, entry.count])).toEqual([
      ["Shooter", 2],
      ["Indie", 1],
      ["RPG", 1],
    ]);
  });
});
