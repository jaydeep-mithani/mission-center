import type { MissionDto, MissionStatus } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import { suggestNextMission } from "../src/lib/suggest";

const NOW = new Date("2026-12-09T12:00:00Z");

function mission(
  name: string,
  status: MissionStatus,
  acquiredAt: string,
  timeToBeatHours: number | null = null,
): MissionDto {
  return {
    id: name,
    game: {
      id: `sample:${name}`,
      source: "sample",
      name,
      coverUrl: null,
      releaseYear: 2020,
      timeToBeatHours,
      mainStoryHours: null,
      completionistHours: null,
      genres: [],
      releaseDate: "2020-12-31",
      releasePrecision: "year",
      shutDown: false,
    },
    platform: { id: 6, name: "PC (Microsoft Windows)", family: "pc" },
    format: null,
    status,
    endless: false,
    progress: 0,
    maxProgress: 0,
    hoursPlayed: null,
    maxHoursPlayed: 0,
    rating: null,
    favourite: false,
    claimed: [],
    acquiredAt,
    startedAt: null,
    accomplishedAt: null,
    lastDebriefRewardAt: null,
    createdAt: acquiredAt,
    updatedAt: acquiredAt,
  };
}

describe("suggestNextMission", () => {
  it("has nothing to suggest without briefed games", () => {
    expect(
      suggestNextMission([mission("Active", "active", "2026-01-01T00:00:00Z")], NOW),
    ).toBeNull();
  });

  it("points at a cold case first", () => {
    const suggestion = suggestNextMission(
      [
        mission("Short", "backlog", "2026-11-01T00:00:00Z", 5),
        mission("Old", "backlog", "2025-06-01T00:00:00Z"),
      ],
      NOW,
    );
    expect(suggestion?.mission.game.name).toBe("Old");
    expect(suggestion?.bonus).toBe(75);
  });

  it("then the shortest game, then whichever waited longest", () => {
    const withTimes = suggestNextMission(
      [
        mission("Long", "backlog", "2026-10-01T00:00:00Z", 60),
        mission("Short", "backlog", "2026-11-01T00:00:00Z", 6),
      ],
      NOW,
    );
    expect(withTimes?.mission.game.name).toBe("Short");

    const withoutTimes = suggestNextMission(
      [
        mission("Newer", "backlog", "2026-11-01T00:00:00Z"),
        mission("Older", "backlog", "2026-03-01T00:00:00Z"),
      ],
      NOW,
    );
    expect(withoutTimes?.mission.game.name).toBe("Older");
  });
});
