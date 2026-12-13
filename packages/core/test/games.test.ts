import { describe, expect, it } from "vitest";
import { formatRelease, isReleased } from "../src/games";

const NOW = new Date("2026-12-13T12:00:00Z");

describe("isReleased", () => {
  it("compares the release date with today", () => {
    expect(isReleased({ releaseDate: "2017-02-24", releasePrecision: "day" }, NOW)).toBe(true);
    expect(isReleased({ releaseDate: "2026-12-13", releasePrecision: "day" }, NOW)).toBe(true);
    expect(isReleased({ releaseDate: "2026-12-14", releasePrecision: "day" }, NOW)).toBe(false);
    // "2028" is stored as the year's last day.
    expect(isReleased({ releaseDate: "2028-12-31", releasePrecision: "year" }, NOW)).toBe(false);
  });

  it("treats announced games without a date as not out, and unknown ones as out", () => {
    expect(isReleased({ releaseDate: null, releasePrecision: "tba" }, NOW)).toBe(false);
    expect(isReleased({ releaseDate: null, releasePrecision: null }, NOW)).toBe(true);
  });
});

describe("formatRelease", () => {
  it("is only as exact as the catalog", () => {
    expect(formatRelease({ releaseDate: "2027-02-23", releasePrecision: "day" })).toBe(
      "Feb 23, 2027",
    );
    expect(formatRelease({ releaseDate: "2027-02-28", releasePrecision: "month" })).toBe(
      "Feb 2027",
    );
    expect(formatRelease({ releaseDate: "2027-09-30", releasePrecision: "quarter" })).toBe(
      "Q3 2027",
    );
    expect(formatRelease({ releaseDate: "2028-12-31", releasePrecision: "year" })).toBe("2028");
    expect(formatRelease({ releaseDate: null, releasePrecision: "tba" })).toBe("TBA");
    expect(formatRelease({ releaseDate: null, releasePrecision: null })).toBeNull();
  });
});
