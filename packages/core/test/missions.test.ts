import { describe, expect, it } from "vitest";
import { hasStarted, reconcileMission } from "../src/missions";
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

  it("accomplishes a mission at 100%", () => {
    expect(reconcileMission({ status: "active", progress: 100 }).status).toBe("accomplished");
    expect(reconcileMission({ status: "shelved", progress: 100 }).status).toBe("accomplished");
  });

  it("lets a game be finished before 100%", () => {
    expect(reconcileMission({ status: "accomplished", progress: 70 })).toEqual({
      status: "accomplished",
      progress: 70,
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
    ["Sega Saturn", "other"],
  ])("files %s under %s", (name, family) => {
    expect(platformFamily(name)).toBe(family);
  });
});
