import type { NextAchievement, XpLogEntryDto } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import { nextSummary, xpSummary } from "../src/lib/summaries";

const next = (name: string, current: number, target: number) =>
  ({ name, current, target }) as NextAchievement;

describe("folded panel summaries", () => {
  it("names the achievement furthest along, not the one with the most done", () => {
    const list = [next("Hall of Fame", 3, 5), next("Quartermaster", 7, 10), next("Arsenal", 9, 50)];
    expect(nextSummary(list)).toBe("Closest: Quartermaster, 7 of 10");
    expect(nextSummary([])).toBe("Every achievement earned");
  });

  it("shows the latest XP, and nothing before there is any", () => {
    const entry = {
      amount: 50,
      label: "Debrief filed",
      createdAt: "2026-12-13T10:00:00Z",
    } as XpLogEntryDto;
    expect(xpSummary([entry], new Date("2026-12-13T12:00:00Z"))).toBe(
      "+50 XP · Debrief filed · 2 hours ago",
    );
    expect(xpSummary([], new Date())).toBeUndefined();
  });
});
