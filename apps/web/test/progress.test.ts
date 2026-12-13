import { describe, expect, it } from "vitest";
import { progressHint } from "../src/lib/progress";

const noTimes = { mainStoryHours: null, completionistHours: null };

describe("progressHint", () => {
  it("explains a finished game's threshold with the game's play times", () => {
    const times = { mainStoryHours: 44.2, completionistHours: 176 };
    expect(
      progressHint(
        { status: "accomplished", progress: 25 },
        { locked: false, threshold: 25, times },
      ),
    ).toBe("Finished starts at 25%: the story takes about 44 of the 176 hours a 100% run does.");
  });

  it("falls back to the default threshold without play times", () => {
    expect(
      progressHint(
        { status: "accomplished", progress: 30 },
        { locked: false, threshold: 30, times: noTimes },
      ),
    ).toBe("Finished starts at 30%. Take it to 100% for platinum.");
  });

  it("says how to leave platinum", () => {
    const platinum = { status: "platinum", progress: 100 } as const;
    expect(progressHint(platinum, { locked: true, threshold: 30, times: noTimes })).toMatch(
      /pick another status/,
    );
    expect(progressHint(platinum, { locked: false, threshold: 30, times: noTimes })).toBe(
      "100% is platinum.",
    );
  });

  it("says nothing for games still in play", () => {
    expect(
      progressHint(
        { status: "active", progress: 40 },
        { locked: false, threshold: 30, times: noTimes },
      ),
    ).toBeNull();
  });
});
