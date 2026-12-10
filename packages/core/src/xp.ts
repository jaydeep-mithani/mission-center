import { daysBetween } from "./dates";
import { hasStarted, type MissionProgress, type MissionStatus } from "./missions";

export const XP_EVENT_KINDS = [
  "mission_acquired",
  "target_marked",
  "target_acquired",
  "service_history",
  "mission_started",
  "progress",
  "debrief",
  "accomplished",
  "long_haul",
  "mastered",
  "cold_case",
  "tactical_retreat",
  "medal",
] as const;
export type XpEventKind = (typeof XP_EVENT_KINDS)[number];

/** Every XP value in one place, so the balance is easy to read and tune. See docs/game-design.md. */
export const XP_VALUES = {
  missionAcquired: 10,
  targetMarked: 5,
  targetAcquired: 15,
  serviceHistory: 25,
  missionStarted: 20,
  perProgressPoint: 1,
  debrief: 5,
  accomplished: 100,
  longHaulPerHour: 5,
  longHaulCap: 150,
  mastered: 150,
  coldCase: 75,
  tacticalRetreat: 5,
} as const;

/** Finishing a game that waited this long in the collection closes a cold case. */
export const COLD_CASE_DAYS = 365;

export interface XpAward {
  kind: XpEventKind;
  amount: number;
  label: string;
}

export function totalXp(awards: readonly XpAward[]): number {
  return awards.reduce((sum, award) => sum + award.amount, 0);
}

/** The bonus for finishing a long game: 5 XP per hour of its usual length, up to 150. */
export function longHaulBonus(timeToBeatHours: number | null): number {
  if (!timeToBeatHours || timeToBeatHours <= 0) return 0;
  return Math.min(XP_VALUES.longHaulCap, Math.round(timeToBeatHours * XP_VALUES.longHaulPerHour));
}

/**
 * Rewards for adding a game. Games added as already finished earn a smaller "service history"
 * reward: the big payouts are saved for play the player reports as it happens.
 */
export function awardsForNewMission(mission: MissionProgress): XpAward[] {
  if (mission.status === "wishlist") {
    return [{ kind: "target_marked", amount: XP_VALUES.targetMarked, label: "Target marked" }];
  }
  const awards: XpAward[] = [
    { kind: "mission_acquired", amount: XP_VALUES.missionAcquired, label: "Mission acquired" },
  ];
  if (mission.status === "accomplished") {
    awards.push({
      kind: "service_history",
      amount: XP_VALUES.serviceHistory,
      label: "Service history logged",
    });
  } else if (hasStarted(mission)) {
    awards.push({
      kind: "mission_started",
      amount: XP_VALUES.missionStarted,
      label: "Mission started",
    });
  }
  return awards;
}

export interface MissionSnapshot {
  status: MissionStatus;
  progress: number;
  hoursPlayed: number | null;
}

export interface DebriefContext {
  before: MissionSnapshot & {
    /** The highest progress ever reported, so lowering and raising it again pays nothing. */
    maxProgress: number;
    acquiredAt: Date | null;
  };
  /** The mission after the debrief, already reconciled. */
  after: MissionSnapshot;
  /** XP kinds this mission has already paid out. Milestones pay once per mission. */
  claimed: ReadonlySet<XpEventKind>;
  /** Whether this mission already paid its daily debrief reward today. */
  debriefedToday: boolean;
  timeToBeatHours: number | null;
  now: Date;
}

/** Works out what a debrief pays. The same rules run in the API and, as a preview, in the apps. */
export function awardsForDebrief(context: DebriefContext): XpAward[] {
  const { before, after, claimed } = context;
  const awards: XpAward[] = [];
  const once = (kind: XpEventKind, amount: number, label: string) => {
    if (!claimed.has(kind)) awards.push({ kind, amount, label });
  };

  if (before.status === "wishlist" && after.status !== "wishlist") {
    once("target_acquired", XP_VALUES.targetAcquired, "Target acquired");
  }

  if (!hasStarted(before) && hasStarted(after)) {
    once("mission_started", XP_VALUES.missionStarted, "Mission started");
  }

  const gained = after.progress - before.maxProgress;
  if (gained > 0) {
    awards.push({
      kind: "progress",
      amount: gained * XP_VALUES.perProgressPoint,
      label: `+${gained}% progress`,
    });
  }

  const finishedNow =
    after.status === "accomplished" &&
    before.status !== "accomplished" &&
    !claimed.has("accomplished") &&
    !claimed.has("service_history");
  if (finishedNow) {
    once("accomplished", XP_VALUES.accomplished, "Mission accomplished");
    const bonus = longHaulBonus(context.timeToBeatHours);
    if (bonus > 0) {
      once(
        "long_haul",
        bonus,
        `Long haul: a ${Math.round(context.timeToBeatHours ?? 0)}-hour game`,
      );
    }
    if (before.acquiredAt && daysBetween(before.acquiredAt, context.now) >= COLD_CASE_DAYS) {
      once("cold_case", XP_VALUES.coldCase, "Cold case closed: it waited over a year");
    }
  }

  if (after.progress === 100 && before.maxProgress < 100) {
    once("mastered", XP_VALUES.mastered, "Mastered: 100% complete");
  }

  if (after.status === "shelved" && before.status !== "shelved") {
    once("tactical_retreat", XP_VALUES.tacticalRetreat, "Tactical retreat");
  }

  const reported =
    after.status !== before.status ||
    after.progress !== before.progress ||
    (after.hoursPlayed ?? 0) > (before.hoursPlayed ?? 0);
  if (reported && after.status !== "wishlist" && !context.debriefedToday) {
    awards.push({ kind: "debrief", amount: XP_VALUES.debrief, label: "Debrief filed" });
  }

  return awards;
}
