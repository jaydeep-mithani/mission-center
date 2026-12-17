import { describe, expect, it } from "vitest";
import { firstName, formatHours, shortPlatformName, timeAgo } from "../src/lib/format";

describe("format", () => {
  it.each([
    ["PC (Microsoft Windows)", "PC"],
    ["PlayStation 5", "PS5"],
    ["Xbox Series X|S", "Xbox Series"],
    ["Nintendo Switch", "Switch"],
    ["Nintendo 3DS", "3DS"],
    ["Nintendo DSi", "DSi"],
    ["Nintendo Switch 2", "Switch 2"],
    ["Nintendo GameCube", "GameCube"],
    ["Nintendo 64", "N64"],
    ["Nintendo Entertainment System", "NES"],
    ["Super Nintendo Entertainment System", "SNES"],
    ["PlayStation Portable", "PSP"],
    ["Wii U", "Wii U"],
  ])("shortens %s to %s", (name, short) => {
    expect(shortPlatformName(name)).toBe(short);
  });

  it.each([
    ["Ada Lovelace", "Ada"],
    ["  Ada   King Lovelace ", "Ada"],
    ["Guest", "Guest"],
  ])("greets %j as %s", (name, first) => {
    expect(firstName(name)).toBe(first);
  });

  it("formats hours", () => {
    expect(formatHours(12)).toBe("12 h");
    expect(formatHours(61.5)).toBe("61.5 h");
  });

  it("says how long ago something happened", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(timeAgo("2026-12-09T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-09T11:30:00Z", now)).toBe("30 minutes ago");
    expect(timeAgo("2026-12-08T12:00:00Z", now)).toBe("yesterday");
    expect(timeAgo("2026-10-01T12:00:00Z", now)).toBe("Oct 1, 2026");
  });
});
