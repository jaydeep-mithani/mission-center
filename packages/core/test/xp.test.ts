import { describe, expect, it } from "vitest";
import {
  awardsForDebrief,
  awardsForNewMission,
  longHaulBonus,
  totalXp,
  type DebriefContext,
  type XpEventKind,
} from "../src/xp";

const NOW = new Date("2026-12-12T10:00:00Z");

function debrief(overrides: {
  before?: Partial<DebriefContext["before"]>;
  after?: Partial<DebriefContext["after"]>;
  claimed?: XpEventKind[];
  debriefedToday?: boolean;
  timeToBeatHours?: number | null;
}) {
  const before: DebriefContext["before"] = {
    status: "active",
    progress: 20,
    maxProgress: 20,
    hoursPlayed: null,
    acquiredAt: new Date("2026-11-01T00:00:00Z"),
    ...overrides.before,
  };
  const after: DebriefContext["after"] = {
    status: before.status,
    progress: before.progress,
    hoursPlayed: before.hoursPlayed,
    ...overrides.after,
  };
  return awardsForDebrief({
    before,
    after,
    claimed: new Set(overrides.claimed ?? []),
    debriefedToday: overrides.debriefedToday ?? false,
    timeToBeatHours: overrides.timeToBeatHours ?? null,
    now: NOW,
  });
}

const kinds = (awards: { kind: XpEventKind }[]) => awards.map((award) => award.kind);

describe("awardsForNewMission", () => {
  it("pays a little for a wishlist target", () => {
    expect(awardsForNewMission({ status: "wishlist", progress: 0 })).toEqual([
      { kind: "target_marked", amount: 5, label: "Target marked" },
    ]);
  });

  it("pays for acquiring, and for starting when the game is already being played", () => {
    expect(kinds(awardsForNewMission({ status: "backlog", progress: 0 }))).toEqual([
      "mission_acquired",
    ]);
    expect(kinds(awardsForNewMission({ status: "active", progress: 30 }))).toEqual([
      "mission_acquired",
      "mission_started",
    ]);
  });

  it("pays a smaller service-history reward for games added as finished", () => {
    const awards = awardsForNewMission({ status: "accomplished", progress: 100 });
    expect(kinds(awards)).toEqual(["mission_acquired", "service_history"]);
    expect(totalXp(awards)).toBe(35);
  });
});

describe("awardsForDebrief", () => {
  it("pays a point per new percent of progress, plus the daily debrief reward", () => {
    const awards = debrief({ after: { progress: 45 } });
    expect(awards).toEqual([
      { kind: "progress", amount: 25, label: "+25% progress" },
      { kind: "debrief", amount: 5, label: "Debrief filed" },
    ]);
  });

  it("only pays progress above the highest progress ever reported", () => {
    const awards = debrief({ before: { progress: 30, maxProgress: 60 }, after: { progress: 65 } });
    expect(awards.find((award) => award.kind === "progress")?.amount).toBe(5);
  });

  it("pays the debrief reward once per mission per day", () => {
    expect(kinds(debrief({ after: { progress: 30 }, debriefedToday: true }))).toEqual(["progress"]);
  });

  it("counts logged hours as something to report", () => {
    expect(kinds(debrief({ before: { hoursPlayed: 3 }, after: { hoursPlayed: 5 } }))).toEqual([
      "debrief",
    ]);
  });

  it("pays nothing when nothing changed", () => {
    expect(debrief({})).toEqual([]);
  });

  it("pays for acquiring a target and starting it in one debrief", () => {
    const awards = debrief({
      before: { status: "wishlist", progress: 0, maxProgress: 0, acquiredAt: null },
      after: { status: "active", progress: 10 },
    });
    expect(kinds(awards)).toEqual(["target_acquired", "mission_started", "progress", "debrief"]);
  });

  it("pays for accomplishing a mission, with a bonus for long games", () => {
    const awards = debrief({
      after: { status: "accomplished", progress: 90 },
      timeToBeatHours: 40,
    });
    expect(awards).toContainEqual({
      kind: "accomplished",
      amount: 100,
      label: "Mission accomplished",
    });
    expect(awards).toContainEqual({
      kind: "long_haul",
      amount: 150,
      label: "Long haul: a 40-hour game",
    });
  });

  it("caps the long-haul bonus", () => {
    expect(longHaulBonus(null)).toBe(0);
    expect(longHaulBonus(8)).toBe(40);
    expect(longHaulBonus(300)).toBe(150);
  });

  it("closes a cold case when the game waited a year", () => {
    const awards = debrief({
      before: { acquiredAt: new Date("2025-06-01T00:00:00Z") },
      after: { status: "accomplished" },
    });
    expect(kinds(awards)).toContain("cold_case");
  });

  it("pays both accomplished and mastered when a game hits 100%", () => {
    const awards = debrief({
      before: { progress: 80, maxProgress: 80 },
      after: { progress: 100, status: "accomplished" },
    });
    expect(kinds(awards)).toEqual(["progress", "accomplished", "mastered", "debrief"]);
    expect(totalXp(awards)).toBe(20 + 100 + 150 + 5);
  });

  it("never pays a milestone twice", () => {
    const awards = debrief({
      before: { status: "shelved" },
      after: { status: "accomplished" },
      claimed: ["accomplished"],
    });
    expect(kinds(awards)).not.toContain("accomplished");
  });

  it("doesn't pay for finishing a game that was added as already finished", () => {
    const awards = debrief({
      before: { status: "active" },
      after: { status: "accomplished" },
      claimed: ["service_history"],
    });
    expect(kinds(awards)).not.toContain("accomplished");
  });

  it("rewards shelving a game rather than punishing it", () => {
    expect(debrief({ after: { status: "shelved" } })).toContainEqual({
      kind: "tactical_retreat",
      amount: 5,
      label: "Tactical retreat",
    });
  });
});
