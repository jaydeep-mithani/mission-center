import { levelInfo, type RewardsDto, type XpAward } from "@mission-center/core";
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
    medals: [],
    xpGained: gained,
    before: levelInfo(xpBefore),
    after: levelInfo(xpBefore + gained),
    objectives: [],
    ...overrides,
  };
}

const award = (kind: XpAward["kind"], amount: number): XpAward => ({ kind, amount, label: kind });

describe("isBigMoment", () => {
  it("keeps everyday debriefs to a toast", () => {
    expect(isBigMoment(rewards([award("progress", 10), award("debrief", 5)], 120))).toBe(false);
  });

  it("stops the player for finishes, level-ups and medals", () => {
    expect(isBigMoment(rewards([award("accomplished", 100)], 120))).toBe(true);
    expect(isBigMoment(rewards([award("progress", 10)], 95))).toBe(true);
    expect(
      isBigMoment(
        rewards([award("mission_acquired", 10)], 0, {
          medals: [
            { id: "first-contact", name: "First Contact", description: "", tier: "bronze", xp: 25 },
          ],
        }),
      ),
    ).toBe(true);
  });
});

describe("celebrationTitle", () => {
  it("names the biggest thing that happened", () => {
    expect(celebrationTitle(rewards([award("progress", 20), award("accomplished", 100)], 0))).toBe(
      "Mission accomplished",
    );
    expect(celebrationTitle(rewards([award("mastered", 150), award("accomplished", 100)], 0))).toBe(
      "Mastered",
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
  it("shows the awards, then the bar, then medals, then the way forward", () => {
    const timeline = rewardTimeline(
      rewards([award("accomplished", 100), award("debrief", 5)], 20, {
        medals: [
          {
            id: "mission-accomplished",
            name: "Mission Accomplished",
            description: "",
            tier: "silver",
            xp: 50,
          },
        ],
      }),
    );
    const lastLine = timeline.lines.at(-1)?.delay ?? 0;
    expect(timeline.bar.delay).toBeGreaterThan(lastLine);
    expect(timeline.levelUp).toBeGreaterThan(timeline.bar.delay);
    expect(timeline.medals[0]?.delay).toBeGreaterThan(timeline.levelUp ?? 0);
    expect(timeline.end).toBeGreaterThan(timeline.medals[0]?.delay ?? 0);
  });

  it("steps through every level gained, and lands the last one before the medals", () => {
    const timeline = rewardTimeline(rewards([award("mastered", 515)], 95));
    expect(timeline.levelUps).toHaveLength(3);
    expect(timeline.levelUps).toEqual([...timeline.levelUps].sort((a, b) => a - b));
    expect(timeline.levelUp).toBe(timeline.levelUps.at(-1));
    expect(timeline.levelUp).toBeLessThan(timeline.bar.delay + timeline.bar.duration);
  });
});
