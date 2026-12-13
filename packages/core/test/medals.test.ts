import { describe, expect, it } from "vitest";
import { EMPTY_STATS, MEDALS, newlyEarnedMedals, type PlayerStats } from "../src/medals";
import { nextObjectives } from "../src/objectives";

const stats = (overrides: Partial<PlayerStats>): PlayerStats => ({ ...EMPTY_STATS, ...overrides });

describe("medals", () => {
  it("have unique ids", () => {
    const ids = MEDALS.map((medal) => medal.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("aren't earned by a new player", () => {
    expect(newlyEarnedMedals(EMPTY_STATS, new Set())).toEqual([]);
  });

  it("are earned when the stats reach their target", () => {
    const earned = newlyEarnedMedals(
      stats({ missions: 1, owned: 1, platformFamilies: 3 }),
      new Set(),
    );
    expect(earned.map((medal) => medal.id)).toEqual(["first-contact", "platform-hopper"]);
  });

  it("are only awarded once", () => {
    expect(newlyEarnedMedals(stats({ missions: 4 }), new Set(["first-contact"]))).toEqual([]);
  });

  it("include Weekend Ops for a Saturday and Sunday of debriefs", () => {
    const earned = newlyEarnedMedals(stats({ weekendOps: true }), new Set());
    expect(earned.map((medal) => medal.id)).toContain("weekend-ops");
  });
});

describe("nextObjectives", () => {
  it("puts the medals closest to being earned first", () => {
    const objectives = nextObjectives(
      stats({ missions: 1, owned: 20, accomplished: 9, favourites: 1 }),
      new Set(["first-contact", "mission-accomplished"]),
    );
    expect(objectives.map((objective) => objective.medalId)).toEqual([
      "ace",
      "armory",
      "hall-of-fame",
    ]);
    expect(objectives[0]).toMatchObject({ name: "Ace", current: 9, target: 10, xp: 150 });
  });

  it("skips medals already earned or unlocked", () => {
    const objectives = nextObjectives(stats({ missions: 1 }), new Set(), 20);
    expect(objectives.map((objective) => objective.medalId)).not.toContain("first-contact");
  });
});
