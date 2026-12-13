/**
 * Every game a player tracks is a mission. Its status says where it is in the player's life:
 * a target they want, a briefed mission they own but haven't started, an active one, one they
 * accomplished (finished), one they took to platinum (100%), or one they started and shelved.
 */
export const MISSION_STATUSES = [
  "wishlist",
  "backlog",
  "active",
  "accomplished",
  "platinum",
  "shelved",
] as const;
export type MissionStatus = (typeof MISSION_STATUSES)[number];

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  wishlist: "Target",
  backlog: "Briefed",
  active: "Active",
  accomplished: "Accomplished",
  platinum: "Platinum",
  shelved: "Shelved",
};

/** Briefed and shelved games are both owned and not being played: shelved ones were started. */
export const MISSION_STATUS_HINTS: Record<MissionStatus, string> = {
  wishlist: "On your wishlist",
  backlog: "Owned, not started yet",
  active: "Playing it now",
  accomplished: "Finished",
  platinum: "100% complete",
  shelved: "Started, then put down",
};

/** Hints for games that work differently: unreleased ones, and endless ones. */
export const PRE_ORDER_HINT = "Pre-ordered, not out yet";
export const ENDLESS_ACTIVE_HINT = "In your rotation";

export const GAME_FORMATS = ["digital", "physical", "subscription"] as const;
export type GameFormat = (typeof GAME_FORMATS)[number];

export const GAME_FORMAT_LABELS: Record<GameFormat, string> = {
  digital: "Digital",
  physical: "Physical",
  subscription: "Subscription",
};

export interface MissionProgress {
  status: MissionStatus;
  /** Completion, 0 to 100. */
  progress: number;
}

export function isOwned(status: MissionStatus): boolean {
  return status !== "wishlist";
}

/** Accomplished and platinum games are both finished. */
export function isFinished(status: MissionStatus): boolean {
  return status === "accomplished" || status === "platinum";
}

export function hasStarted({ status, progress }: MissionProgress): boolean {
  return status === "active" || isFinished(status) || progress > 0;
}

/** How long a game takes, from the catalog. These set how far along a finished game must be. */
export interface PlayTimes {
  /** Hours to finish the main story, without extras. */
  mainStoryHours: number | null;
  /** Hours to do everything: 100%. */
  completionistHours: number | null;
}

/** The least progress a finished game shows when the catalog has no play times. */
export const DEFAULT_FINISH_THRESHOLD = 30;

/**
 * The least progress a finished game can show: how much of a 100% run the main story takes.
 * Breath of the Wild's 100% includes 900 hidden seeds, so its story is about 15% of it. Kept
 * between 10% and 90%, because crowd-sourced play times can be wild.
 */
export function finishThreshold({ mainStoryHours, completionistHours }: PlayTimes): number {
  if (!mainStoryHours || !completionistHours) return DEFAULT_FINISH_THRESHOLD;
  return Math.min(90, Math.max(10, Math.round((mainStoryHours / completionistHours) * 100)));
}

/** What a game allows: whether it's out yet, and whether it ever ends. */
export interface MissionRules {
  /** The least progress a finished game shows. See finishThreshold. */
  threshold?: number;
  /**
   * An endless game, such as an online shooter or an MMO, has no ending to reach: it has no
   * progress, and it can't be finished. Players log hours instead.
   */
  endless?: boolean;
}

/** The statuses a game can have before it's out: a target, or a pre-order. */
export const PRE_RELEASE_STATUSES: readonly MissionStatus[] = ["wishlist", "backlog"];

/** The statuses a mission can take, given whether its game is out and whether it ends. */
export function allowedStatuses({
  released,
  endless,
}: {
  released: boolean;
  endless: boolean;
}): MissionStatus[] {
  if (!released) return [...PRE_RELEASE_STATUSES];
  return MISSION_STATUSES.filter((status) => !endless || !isFinished(status));
}

/**
 * Keeps status and progress consistent:
 * - a target (wishlist) has no progress yet;
 * - an endless game has no progress, and can't be finished: a finished one becomes active;
 * - progress on a briefed mission means it has started;
 * - platinum is 100%, and 100% is platinum;
 * - a finished game shows at least the game's finish threshold.
 */
export function reconcileMission(
  { status, progress }: MissionProgress,
  { threshold = DEFAULT_FINISH_THRESHOLD, endless = false }: MissionRules = {},
): MissionProgress {
  if (status === "wishlist") return { status, progress: 0 };
  if (endless) return { status: isFinished(status) ? "active" : status, progress: 0 };
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));
  if (status === "platinum" || clamped === 100) return { status: "platinum", progress: 100 };
  if (status === "accomplished") return { status, progress: Math.max(clamped, threshold) };
  if (clamped > 0 && status === "backlog") return { status: "active", progress: clamped };
  return { status, progress: clamped };
}
