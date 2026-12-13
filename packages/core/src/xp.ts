import { daysBetween } from "./dates";
import { hasStarted, isFinished, type MissionProgress, type MissionStatus } from "./missions";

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
  "platinum",
  "cold_case",
  "tactical_retreat",
  "ribbon",
  "achievement",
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
  platinum: 150,
  coldCase: 75,
  tacticalRetreat: 5,
} as const;

/** Finishing a game that waited this long in the collection closes a cold case. */
export const COLD_CASE_DAYS = 365;

/**
 * Endless games never finish, so they pay service ribbons for hours instead: one for each
 * milestone, the first time the logged hours reach it. A campaign game pays about 500 XP from
 * start to platinum; every ribbon together pays 550 at 1,000 hours.
 */
export const RIBBONS = [
  { hours: 10, xp: 20 },
  { hours: 25, xp: 30 },
  { hours: 50, xp: 50 },
  { hours: 100, xp: 75 },
  { hours: 250, xp: 100 },
  { hours: 500, xp: 125 },
  { hours: 1000, xp: 150 },
] as const;
export type Ribbon = (typeof RIBBONS)[number];

/** The ribbons between the most hours ever logged and the hours logged now. */
export function ribbonsEarned(bestHours: number, hours: number | null): Ribbon[] {
  return RIBBONS.filter((ribbon) => ribbon.hours > bestHours && ribbon.hours <= (hours ?? 0));
}

/** The next ribbon to aim for, and the one before it, to draw progress between them. */
export function ribbonProgress(hours: number): { from: number; next: Ribbon | null } {
  const next = RIBBONS.find((ribbon) => ribbon.hours > hours) ?? null;
  const index = next ? RIBBONS.indexOf(next) : RIBBONS.length;
  return { from: index > 0 ? (RIBBONS[index - 1]?.hours ?? 0) : 0, next };
}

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
 * Rewards for adding a game. Games added as already finished, platinum included, earn a smaller
 * "service history" reward: the big payouts are saved for play reported as it happens.
 */
export function awardsForNewMission(mission: MissionProgress): XpAward[] {
  if (mission.status === "wishlist") {
    return [{ kind: "target_marked", amount: XP_VALUES.targetMarked, label: "Target marked" }];
  }
  const awards: XpAward[] = [
    { kind: "mission_acquired", amount: XP_VALUES.missionAcquired, label: "Mission acquired" },
  ];
  if (isFinished(mission.status)) {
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
    /** The most hours ever logged, so ribbons pay once. */
    maxHoursPlayed: number;
    acquiredAt: Date | null;
  };
  /** The mission after the debrief, already reconciled. */
  after: MissionSnapshot & {
    /** Endless games pay ribbons for hours instead of progress. */
    endless: boolean;
  };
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
    isFinished(after.status) &&
    !isFinished(before.status) &&
    !claimed.has("accomplished") &&
    !claimed.has("service_history");
  if (finishedNow) {
    once("accomplished", XP_VALUES.accomplished, "Mission complete");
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

  // A game added at 100% has paid for service history, and already has a best of 100%.
  if (after.status === "platinum" && before.maxProgress < 100) {
    once("platinum", XP_VALUES.platinum, "Platinum: 100% complete");
  }

  if (after.status === "shelved" && before.status !== "shelved") {
    once("tactical_retreat", XP_VALUES.tacticalRetreat, "Tactical retreat");
  }

  if (after.endless && after.status !== "wishlist") {
    for (const ribbon of ribbonsEarned(before.maxHoursPlayed, after.hoursPlayed)) {
      awards.push({
        kind: "ribbon",
        amount: ribbon.xp,
        label: `Service ribbon: ${ribbon.hours.toLocaleString("en")} hours`,
      });
    }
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
