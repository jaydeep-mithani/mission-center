import type { MissionDto } from "./contracts";
import { localDateKey } from "./dates";
import { finishThreshold, reconcileMission, type MissionStatus } from "./missions";
import { awardsForDebrief, type XpAward } from "./xp";

export interface DebriefDraft {
  status?: MissionStatus;
  progress?: number;
  hoursPlayed?: number | null;
  endless?: boolean;
}

/** Whether a reward last paid at `paidAt` was paid on the same local day as `now`. */
export function isSameLocalDay(paidAt: string | Date | null, now: Date, timeZone: string): boolean {
  if (!paidAt) return false;
  return localDateKey(new Date(paidAt), timeZone) === localDateKey(now, timeZone);
}

/**
 * Previews what a debrief will pay, using the same rules as the API. Achievements aren't
 * included: they depend on the player's whole history, which the server works out.
 */
export function projectDebriefAwards(
  mission: MissionDto,
  draft: DebriefDraft,
  now = new Date(),
  timeZone = "UTC",
): XpAward[] {
  const endless = draft.endless ?? mission.endless;
  const after = reconcileMission(
    { status: draft.status ?? mission.status, progress: draft.progress ?? mission.progress },
    { threshold: finishThreshold(mission.game), endless },
  );
  return awardsForDebrief({
    before: {
      status: mission.status,
      progress: mission.progress,
      hoursPlayed: mission.hoursPlayed,
      maxProgress: mission.maxProgress,
      maxHoursPlayed: mission.maxHoursPlayed,
      acquiredAt: mission.acquiredAt ? new Date(mission.acquiredAt) : null,
    },
    after: {
      ...after,
      endless,
      hoursPlayed: draft.hoursPlayed !== undefined ? draft.hoursPlayed : mission.hoursPlayed,
    },
    claimed: new Set(mission.claimed),
    debriefedToday: isSameLocalDay(mission.lastDebriefRewardAt, now, timeZone),
    timeToBeatHours: mission.game.timeToBeatHours,
    now,
  });
}
