import { describe, expect, it } from "vitest";
import {
  DEFAULT_FINISH_THRESHOLD,
  allowedStatuses,
  finishThreshold,
  hasStarted,
  isFinished,
  reconcileMission,
} from "../src/missions";
import { platformFamily } from "../src/platforms";

describe("reconcileMission", () => {
  it("keeps targets at zero progress", () => {
    expect(reconcileMission({ status: "wishlist", progress: 40 })).toEqual({
      status: "wishlist",
      progress: 0,
    });
  });

  it("starts a briefed mission once it has progress", () => {
    expect(reconcileMission({ status: "backlog", progress: 12 })).toEqual({
      status: "active",
      progress: 12,
    });
  });

  it("makes 100% platinum, and platinum 100%", () => {
    expect(reconcileMission({ status: "active", progress: 100 }).status).toBe("platinum");
    expect(reconcileMission({ status: "accomplished", progress: 100 }).status).toBe("platinum");
    expect(reconcileMission({ status: "platinum", progress: 40 })).toEqual({
      status: "platinum",
      progress: 100,
    });
  });

  it("lets a game be finished before 100%, but not below its finish threshold", () => {
    expect(reconcileMission({ status: "accomplished", progress: 70 }, { threshold: 25 })).toEqual({
      status: "accomplished",
      progress: 70,
    });
    expect(
      reconcileMission({ status: "accomplished", progress: 10 }, { threshold: 25 }).progress,
    ).toBe(25);
    expect(reconcileMission({ status: "accomplished", progress: 0 }).progress).toBe(
      DEFAULT_FINISH_THRESHOLD,
    );
  });

  it("gives endless games no progress, and never finishes them", () => {
    const endless = { endless: true };
    expect(reconcileMission({ status: "active", progress: 60 }, endless)).toEqual({
      status: "active",
      progress: 0,
    });
    expect(reconcileMission({ status: "platinum", progress: 100 }, endless).status).toBe("active");
    expect(reconcileMission({ status: "accomplished", progress: 50 }, endless).status).toBe(
      "active",
    );
    expect(reconcileMission({ status: "shelved", progress: 10 }, endless)).toEqual({
      status: "shelved",
      progress: 0,
    });
  });

  it("clamps and rounds progress", () => {
    expect(reconcileMission({ status: "active", progress: 140 }).progress).toBe(100);
    expect(reconcileMission({ status: "active", progress: -5 }).progress).toBe(0);
    expect(reconcileMission({ status: "active", progress: 33.6 }).progress).toBe(34);
  });

  it("knows when a mission has started", () => {
    expect(hasStarted({ status: "backlog", progress: 0 })).toBe(false);
    expect(hasStarted({ status: "shelved", progress: 0 })).toBe(false);
    expect(hasStarted({ status: "shelved", progress: 20 })).toBe(true);
    expect(hasStarted({ status: "active", progress: 0 })).toBe(true);
    expect(hasStarted({ status: "platinum", progress: 100 })).toBe(true);
  });

  it("counts accomplished and platinum games as finished", () => {
    expect(isFinished("accomplished")).toBe(true);
    expect(isFinished("platinum")).toBe(true);
    expect(isFinished("shelved")).toBe(false);
  });
});

describe("allowedStatuses", () => {
  it("allows every status for a game that's out and ends", () => {
    expect(allowedStatuses({ released: true, endless: false })).toEqual([
      "wishlist",
      "backlog",
      "active",
      "accomplished",
      "platinum",
      "shelved",
    ]);
  });

  it("keeps games that aren't out to targets and pre-orders", () => {
    expect(allowedStatuses({ released: false, endless: false })).toEqual(["wishlist", "backlog"]);
    expect(allowedStatuses({ released: false, endless: true })).toEqual(["wishlist", "backlog"]);
  });

  it("never finishes an endless game", () => {
    expect(allowedStatuses({ released: true, endless: true })).toEqual([
      "wishlist",
      "backlog",
      "active",
      "shelved",
    ]);
  });
});

describe("finishThreshold", () => {
  it("is the share of a 100% run the main story takes", () => {
    // Elden Ring on IGDB: about 44 hours for the story, 173 for everything.
    expect(finishThreshold({ mainStoryHours: 43.6, completionistHours: 173.3 })).toBe(25);
  });

  it("stays between 10% and 90% when play times are odd", () => {
    expect(finishThreshold({ mainStoryHours: 98, completionistHours: 20_416 })).toBe(10);
    expect(finishThreshold({ mainStoryHours: 30, completionistHours: 20 })).toBe(90);
  });

  it("falls back to 30% without play times", () => {
    expect(finishThreshold({ mainStoryHours: null, completionistHours: 50 })).toBe(30);
    expect(finishThreshold({ mainStoryHours: 12, completionistHours: null })).toBe(30);
  });
});

describe("platformFamily", () => {
  it.each([
    ["PlayStation 5", "playstation"],
    ["PS Vita", "playstation"],
    ["Xbox Series X|S", "xbox"],
    ["Nintendo Switch", "nintendo"],
    ["Wii U", "nintendo"],
    ["Game Boy Advance", "nintendo"],
    ["PC (Microsoft Windows)", "pc"],
    ["Mac", "pc"],
    ["Linux", "pc"],
    ["Android", "mobile"],
    ["iOS", "mobile"],
    ["Windows Phone", "mobile"],
    ["Windows Mobile", "mobile"],
    ["Nintendo 64", "nintendo"],
    ["Family Computer", "nintendo"],
    ["Super Famicom", "nintendo"],
    ["Super NES CD-ROM System", "nintendo"],
    ["Game & Watch", "nintendo"],
    ["Satellaview", "nintendo"],
    ["SteamVR", "pc"],
    ["DOS", "pc"],
    ["Sega Saturn", "other"],
    ["Sega Mega Drive/Genesis", "other"],
    ["TurboGrafx-16/PC Engine", "other"],
    ["PC-FX", "other"],
  ])("files %s under %s", (name, family) => {
    expect(platformFamily(name)).toBe(family);
  });
});
