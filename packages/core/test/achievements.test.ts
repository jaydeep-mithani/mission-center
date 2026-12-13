import { describe, expect, it } from "vitest";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS,
  DIFFICULTIES,
  EMPTY_STATS,
  newlyEarnedAchievements,
  nextAchievements,
  type PlayerStats,
} from "../src/achievements";

const stats = (overrides: Partial<PlayerStats>): PlayerStats => ({ ...EMPTY_STATS, ...overrides });
const ids = (list: readonly { id: string }[]) => list.map((entry) => entry.id);

describe("achievements", () => {
  it("have unique ids, and take their tier and XP from their difficulty", () => {
    expect(new Set(ids(ACHIEVEMENTS)).size).toBe(ACHIEVEMENTS.length);
    for (const achievement of ACHIEVEMENTS) {
      expect(achievement).toMatchObject(DIFFICULTIES[achievement.difficulty]);
    }
  });

  it("run from easiest to hardest within each category", () => {
    for (const category of ACHIEVEMENT_CATEGORIES) {
      const difficulties = ACHIEVEMENTS.filter(
        (achievement) => achievement.category === category.id,
      ).map((achievement) => achievement.difficulty);
      expect(difficulties.length).toBeGreaterThan(0);
      expect(difficulties).toEqual([...difficulties].sort((a, b) => a - b));
    }
  });

  it("aren't earned by a new player", () => {
    expect(newlyEarnedAchievements(EMPTY_STATS, new Set())).toEqual([]);
  });

  it("are earned when the stats reach their target, and only once", () => {
    const earned = newlyEarnedAchievements(
      stats({ missions: 1, owned: 1, platformFamilies: 3 }),
      new Set(),
    );
    expect(ids(earned)).toEqual(["first-contact", "second-front", "platform-hopper"]);
    expect(newlyEarnedAchievements(stats({ missions: 4 }), new Set(["first-contact"]))).toEqual([]);
  });

  it("count genres, hours, streaks and long games", () => {
    const earned = ids(
      newlyEarnedAchievements(
        stats({
          finishedGenres: ["rpg", "hack-and-slash", "indie"],
          genresCovered: 3,
          hoursPlayed: 12.5,
          longestStreak: 3,
          longestFinishHours: 45,
          weekendOps: true,
        }),
        new Set(),
      ),
    );
    expect(earned).toEqual(
      expect.arrayContaining([
        "party-leader",
        "close-quarters",
        "indie-spirit",
        "versatile",
        "warm-up",
        "on-a-roll",
        "marathon",
        "weekend-ops",
      ]),
    );
    expect(earned).not.toContain("marksman");
    expect(earned).not.toContain("epic");
  });
});

describe("nextAchievements", () => {
  it("start a new player on the quickest wins", () => {
    expect(ids(nextAchievements(EMPTY_STATS, new Set()))).toEqual([
      "first-contact",
      "boots-on-the-ground",
      "first-report",
    ]);
  });

  it("never show two from the same category", () => {
    const next = nextAchievements(
      stats({ missions: 2, owned: 9, endlessGames: 1 }),
      new Set(["first-contact"]),
      20,
    );
    const categories = next.map((achievement) => achievement.category);
    expect(next.length).toBe(ACHIEVEMENT_CATEGORIES.length);
    expect(new Set(categories).size).toBe(categories.length);
  });

  it("only suggest endless achievements to players with an endless game", () => {
    const categories = (endlessGames: number) =>
      nextAchievements(stats({ missions: 2, owned: 2, endlessGames }), new Set(), 20).map(
        (achievement) => achievement.category,
      );
    expect(categories(0)).not.toContain("endless");
    expect(categories(1)).toContain("endless");
  });

  it("keep big asks like Platform Hopper below the quick wins", () => {
    // A few games in, all on one console.
    const player = stats({
      missions: 6,
      owned: 5,
      started: 3,
      accomplished: 1,
      debriefs: 4,
      longestStreak: 2,
      favourites: 1,
      platformFamilies: 1,
    });
    const unlocked = new Set([
      "first-contact",
      "boots-on-the-ground",
      "mission-accomplished",
      "first-report",
      "first-star",
    ]);
    expect(ids(nextAchievements(player, unlocked))).toEqual([
      "on-a-roll",
      "quartermaster",
      "hall-of-fame",
    ]);
    const all = ids(nextAchievements(player, unlocked, 8));
    expect(all.indexOf("second-front")).toBeGreaterThan(4);
  });

  it("put forward the genre of a game being played", () => {
    const next = nextAchievements(stats({ activeGenres: ["rpg"] }), new Set(), 8);
    expect(next.find((achievement) => achievement.category === "genres")?.id).toBe("party-leader");
  });

  it("say how far along each one is", () => {
    const next = nextAchievements(stats({ missions: 3, owned: 9 }), new Set(["first-contact"]), 8);
    expect(next.find((achievement) => achievement.id === "quartermaster")).toMatchObject({
      name: "Quartermaster",
      category: "collection",
      tier: "bronze",
      xp: 50,
      current: 9,
      target: 10,
    });
  });

  it("don't suggest shelving a game", () => {
    const campaigns = ACHIEVEMENTS.filter(
      (achievement) => achievement.category === "campaigns" && achievement.suggested !== false,
    );
    const next = nextAchievements(EMPTY_STATS, new Set(ids(campaigns)), 8);
    expect(ids(next)).not.toContain("tactical-retreat");
  });
});
