import type { MissionDto } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import { intelDropMission, intelDropTidbit } from "../src/lib/intel-drop";

const mission = (gameId: string, id = gameId) => ({ id, game: { id: gameId } }) as MissionDto;

describe("intel drop", () => {
  const missions = ["igdb:3", "igdb:1", "igdb:2", "igdb:4", "igdb:5"].map((id) => mission(id));

  it("picks the same game all day, whatever order the missions come in", () => {
    const pick = intelDropMission(missions, "2026-12-13");
    expect(intelDropMission([...missions].reverse(), "2026-12-13")).toBe(pick);
  });

  it("moves on to other games on other days", () => {
    const days = Array.from(
      { length: 14 },
      (_, day) => `2026-12-${String(day + 1).padStart(2, "0")}`,
    );
    const picked = new Set(days.map((day) => intelDropMission(missions, day)?.game.id));
    expect(picked.size).toBeGreaterThan(2);
  });

  it("counts a game on two platforms once, and has nothing to pick from an empty hangar", () => {
    const twice = [mission("igdb:1", "a"), mission("igdb:1", "b")];
    expect(intelDropMission(twice, "2026-12-13")?.id).toBe("a");
    expect(intelDropMission([], "2026-12-13")).toBeNull();
  });

  it("picks a fact from the three most surprising", () => {
    const tidbits = ["a", "b", "c", "d", "e"].map((id) => ({ id, text: id }));
    const days = Array.from(
      { length: 30 },
      (_, day) => `2026-11-${String(day + 1).padStart(2, "0")}`,
    );
    const picked = new Set(days.map((day) => intelDropTidbit(tidbits, day, "igdb:1")?.id));
    expect([...picked].sort()).toEqual(["a", "b", "c"]);
    expect(intelDropTidbit([], "2026-12-13", "igdb:1")).toBeNull();
  });
});
