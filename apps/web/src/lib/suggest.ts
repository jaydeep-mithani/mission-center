import { COLD_CASE_DAYS, isReleased, XP_VALUES, type MissionDto } from "@mission-complete/core";

export interface Suggestion {
  mission: MissionDto;
  reason: string;
  /** The bonus XP to point out. */
  bonus: number;
  bonusLabel: string;
}

const DAY_MS = 86_400_000;

/**
 * Picks a briefed (owned, not started) game to play next: one that's waited a year first, since
 * finishing it closes a cold case, then the shortest game, then whichever has waited longest.
 * Pre-orders can't be started yet, and endless games have no finish to aim for.
 */
export function suggestNextMission(missions: MissionDto[], now: Date): Suggestion | null {
  const briefed = missions.filter(
    (mission) => mission.status === "backlog" && !mission.endless && isReleased(mission.game, now),
  );
  if (briefed.length === 0) return null;

  const waitedDays = (mission: MissionDto) =>
    (now.getTime() - Date.parse(mission.acquiredAt ?? mission.createdAt)) / DAY_MS;
  const byLongestWait = [...briefed].sort((a, b) => waitedDays(b) - waitedDays(a));

  const coldCase = byLongestWait.find((mission) => waitedDays(mission) >= COLD_CASE_DAYS);
  if (coldCase) {
    const months = Math.floor(waitedDays(coldCase) / 30);
    return {
      mission: coldCase,
      reason: `It's waited ${months} months. Finish it to close a cold case.`,
      bonus: XP_VALUES.coldCase,
      bonusLabel: "Cold case bonus",
    };
  }

  const quickest = briefed
    .filter((mission) => mission.game.timeToBeatHours !== null)
    .sort((a, b) => (a.game.timeToBeatHours ?? 0) - (b.game.timeToBeatHours ?? 0))[0];
  if (quickest) {
    return {
      mission: quickest,
      reason: `About ${Math.round(quickest.game.timeToBeatHours ?? 0)} hours to finish.`,
      bonus: XP_VALUES.missionStarted,
      bonusLabel: "For starting it",
    };
  }

  const oldest = byLongestWait[0];
  if (!oldest) return null;
  return {
    mission: oldest,
    reason: "It's waited longest in your hangar.",
    bonus: XP_VALUES.missionStarted,
    bonusLabel: "For starting it",
  };
}
