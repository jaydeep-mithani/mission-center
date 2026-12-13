import { levelInfo, type RewardsDto, type XpAward } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import {
  celebrationTitle,
  isBigMoment,
  rewardTimeline,
  xpBarKeyframes,
} from "../src/lib/celebrate";

function rewards(
  awards: XpAward[],
  xpBefore: number,
  overrides: Partial<RewardsDto> = {},
): RewardsDto {
  const gained = awards.reduce((sum, award) => sum + award.amount, 0);
  return {
    awards,
    achievements: [],
    xpGained: gained,
    before: levelInfo(xpBefore),
    after: levelInfo(xpBefore + gained),
    next: [],
    ...overrides,
  };
}

const award = (kind: XpAward["kind"], amount: number): XpAward => ({ kind, amount, label: kind });

describe("isBigMoment", () => {
  it("keeps everyday debriefs to a toast", () => {
    expect(isBigMoment(rewards([award("progress", 10), award("debrief", 5)], 120))).toBe(false);
  });

  it("stops the player for finishes, platinum, level-ups and achievements", () => {
    expect(isBigMoment(rewards([award("accomplished", 100)], 120))).toBe(true);
    expect(isBigMoment(rewards([award("platinum", 150)], 120))).toBe(true);
    expect(isBigMoment(rewards([award("progress", 10)], 95))).toBe(true);
    expect(
      isBigMoment(
        rewards([], 0, {
          achievements: [
            {
              id: "first-star",
              name: "First Star",
              description: "",
              category: "hall-of-fame",
              tier: "bronze",
              xp: 25,
            },
          ],
        }),
      ),
    ).toBe(true);
  });
});

describe("celebrationTitle", () => {
  it("names the biggest thing that happened", () => {
    expect(celebrationTitle(rewards([award("progress", 20), award("accomplished", 100)], 0))).toBe(
      "Mission complete",
    );
    expect(celebrationTitle(rewards([award("platinum", 150), award("accomplished", 100)], 0))).toBe(
      "Platinum",
    );
    expect(celebrationTitle(rewards([award("progress", 5)], 0))).toBe("Debrief filed");
  });
});

describe("xpBarKeyframes", () => {
  it("fills straight to the new progress within a level", () => {
    expect(xpBarKeyframes(levelInfo(120), levelInfo(240))).toEqual({
      scales: [0.1, 0.7],
      times: [0, 1],
      levelUps: [],
    });
  });

  it("tops out, empties and fills again for each level gained", () => {
    const frames = xpBarKeyframes(levelInfo(50), levelInfo(450));
    expect(frames.scales).toEqual([0.5, 1, 0, 1, 0, 0.5]);
    expect(frames.levelUps).toHaveLength(2);
    expect(frames.times).toEqual([...frames.times].sort((a, b) => a - b));
    expect(frames.times.at(-1)).toBe(1);
  });
});

describe("rewardTimeline", () => {
  it("shows the awards, then the bar, then achievements, then the way forward", () => {
    const timeline = rewardTimeline(
      rewards([award("accomplished", 100), award("debrief", 5)], 20, {
        achievements: [
          {
            id: "mission-accomplished",
            name: "Mission Accomplished",
            description: "",
            category: "campaigns",
            tier: "bronze",
            xp: 50,
          },
        ],
      }),
    );
    const lastLine = timeline.lines.at(-1)?.delay ?? 0;
    expect(timeline.bar.delay).toBeGreaterThan(lastLine);
    expect(timeline.levelUp).toBeGreaterThan(timeline.bar.delay);
    expect(timeline.achievements[0]?.delay).toBeGreaterThan(timeline.levelUp ?? 0);
    expect(timeline.end).toBeGreaterThan(timeline.achievements[0]?.delay ?? 0);
  });

  it("steps through every level gained, and lands the last one before the achievements", () => {
    const timeline = rewardTimeline(rewards([award("platinum", 515)], 95));
    expect(timeline.levelUps).toHaveLength(3);
    expect(timeline.levelUps).toEqual([...timeline.levelUps].sort((a, b) => a - b));
    expect(timeline.levelUp).toBe(timeline.levelUps.at(-1));
    expect(timeline.levelUp).toBeLessThan(timeline.bar.delay + timeline.bar.duration);
  });
});
