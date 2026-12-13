/**
 * Every game a player tracks is a mission. Its status says where it is in the player's life:
 * a target they want, a briefed mission they own but haven't started, an active one, one they
 * accomplished, or one they shelved.
 */
export const MISSION_STATUSES = [
  "wishlist",
  "backlog",
  "active",
  "accomplished",
  "shelved",
] as const;
export type MissionStatus = (typeof MISSION_STATUSES)[number];

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  wishlist: "Target",
  backlog: "Briefed",
  active: "Active",
  accomplished: "Accomplished",
  shelved: "Shelved",
};

export const MISSION_STATUS_HINTS: Record<MissionStatus, string> = {
  wishlist: "On your wishlist",
  backlog: "Owned, not started yet",
  active: "Playing it now",
  accomplished: "Finished",
  shelved: "Set aside for now",
};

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

export function hasStarted({ status, progress }: MissionProgress): boolean {
  return status === "active" || status === "accomplished" || progress > 0;
}

/**
 * Keeps status and progress consistent:
 * - a target (wishlist) has no progress yet;
 * - progress on a briefed mission means it has started;
 * - 100% means the mission is accomplished.
 */
export function reconcileMission({ status, progress }: MissionProgress): MissionProgress {
  if (status === "wishlist") return { status, progress: 0 };
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));
  if (clamped === 100) return { status: "accomplished", progress: clamped };
  if (clamped > 0 && status === "backlog") return { status: "active", progress: clamped };
  return { status, progress: clamped };
}
