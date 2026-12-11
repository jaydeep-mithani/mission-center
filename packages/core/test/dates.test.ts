import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, hasWeekendPair, localDateKey } from "../src/dates";
import { isSameLocalDay } from "../src/projection";

describe("dates", () => {
  it("finds the local calendar date in a time zone", () => {
    const instant = new Date("2026-12-11T20:00:00Z");
    expect(localDateKey(instant, "UTC")).toBe("2026-12-11");
    expect(localDateKey(instant, "Asia/Kolkata")).toBe("2026-12-12");
    expect(localDateKey(instant, "America/Los_Angeles")).toBe("2026-12-11");
  });

  it("falls back to UTC for an unknown time zone", () => {
    expect(localDateKey(new Date("2026-12-11T20:00:00Z"), "Mars/Olympus_Mons")).toBe("2026-12-11");
  });

  it("does date arithmetic on date keys", () => {
    expect(dayOfWeek("2026-12-12")).toBe(6);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("spots a Saturday followed by its Sunday", () => {
    expect(hasWeekendPair(["2026-12-12", "2026-12-13"])).toBe(true);
    expect(hasWeekendPair(["2026-12-13", "2026-12-19"])).toBe(false);
    expect(hasWeekendPair([])).toBe(false);
  });

  it("compares days in the player's own time zone", () => {
    // 23:30 on the 11th in India; "now" is 01:30 on the 12th there.
    const paidAt = "2026-12-11T18:00:00Z";
    const now = new Date("2026-12-11T20:00:00Z");
    expect(isSameLocalDay(paidAt, now, "UTC")).toBe(true);
    expect(isSameLocalDay(paidAt, now, "Asia/Kolkata")).toBe(false);
    expect(isSameLocalDay(null, now, "UTC")).toBe(false);
  });
});
