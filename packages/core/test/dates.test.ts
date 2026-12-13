import { describe, expect, it } from "vitest";
import {
  addDays,
  dayOfWeek,
  daysFrom,
  hasWeekendPair,
  localDateKey,
  longestStreak,
  startOfWeek,
} from "../src/dates";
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

  it("finds the Monday a week starts on, and counts days between dates", () => {
    // 2026-12-09 is a Wednesday; 2026-12-13 a Sunday.
    expect(startOfWeek("2026-12-09")).toBe("2026-12-07");
    expect(startOfWeek("2026-12-13")).toBe("2026-12-07");
    expect(startOfWeek("2026-12-07")).toBe("2026-12-07");
    expect(startOfWeek("2027-01-01")).toBe("2026-12-28");
    expect(daysFrom("2026-12-07", "2026-12-09")).toBe(2);
    expect(daysFrom("2026-12-09", "2026-12-07")).toBe(-2);
    expect(daysFrom("2026-02-27", "2026-03-02")).toBe(3);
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

  it("finds the most days in a row, across month ends", () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(["2026-12-12"])).toBe(1);
    expect(
      longestStreak(["2026-11-30", "2026-12-01", "2026-12-01", "2026-12-02", "2026-12-04"]),
    ).toBe(3);
    expect(longestStreak(["2026-12-20", "2026-12-18", "2026-12-19", "2026-12-10"])).toBe(3);
  });
});
