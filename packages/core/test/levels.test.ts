import { describe, expect, it } from "vitest";
import { levelForXp, levelInfo, rankForLevel, xpForLevel } from "../src/levels";

describe("levels", () => {
  it("costs 100 XP more for each level", () => {
    expect([1, 2, 3, 4, 5, 10].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000, 4500]);
  });

  it("finds the level for an XP total, including exact thresholds", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(299)).toBe(2);
    expect(levelForXp(300)).toBe(3);
    expect(levelForXp(4500)).toBe(10);
    expect(levelForXp(-50)).toBe(1);
  });

  it("agrees with xpForLevel for the first 200 levels", () => {
    for (let level = 1; level <= 200; level += 1) {
      expect(levelForXp(xpForLevel(level))).toBe(level);
      expect(levelForXp(xpForLevel(level + 1) - 1)).toBe(level);
    }
  });

  it("promotes through the ranks", () => {
    expect(rankForLevel(1).title).toBe("Recruit");
    expect(rankForLevel(2).title).toBe("Recruit");
    expect(rankForLevel(3).title).toBe("Cadet");
    expect(rankForLevel(12).title).toBe("Captain");
    expect(rankForLevel(99).title).toBe("Legend");
  });

  it("describes progress through the current level", () => {
    const info = levelInfo(450);
    expect(info).toMatchObject({
      level: 3,
      levelStartXp: 300,
      nextLevelXp: 600,
      progress: 0.5,
      rank: { title: "Cadet" },
      nextRank: { title: "Specialist" },
    });
  });

  it("has no next rank at the top", () => {
    expect(levelInfo(xpForLevel(40)).nextRank).toBeNull();
  });
});
