import type { NextAchievement, XpLogEntryDto } from "@mission-complete/core";
import { timeAgo } from "./format";

/** One-line summaries for HQ's folded panels. */

/** The achievement closest to unlocking, by share of the way there. */
export function nextSummary(next: readonly NextAchievement[]): string {
  const closest = next.reduce<NextAchievement | undefined>(
    (best, entry) =>
      !best || entry.current / entry.target > best.current / best.target ? entry : best,
    undefined,
  );
  if (!closest) return "Every achievement earned";
  return `Closest: ${closest.name}, ${closest.current} of ${closest.target}`;
}

/** The latest XP earned. */
export function xpSummary(recentXp: readonly XpLogEntryDto[], asOf: Date): string | undefined {
  const latest = recentXp[0];
  if (!latest) return undefined;
  return `+${latest.amount} XP · ${latest.label} · ${timeAgo(latest.createdAt, asOf)}`;
}
