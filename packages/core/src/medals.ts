/** What the medal rules look at. The API works these out from a player's missions and history. */
export interface PlayerStats {
  /** Every tracked game, wishlist included. */
  missions: number;
  owned: number;
  /** Games on the wishlist. */
  targets: number;
  /** Owned games that have been started. */
  started: number;
  accomplished: number;
  /** Games taken to 100% while being tracked. */
  mastered: number;
  coldCases: number;
  /** Kinds of platform owned on: PC, PlayStation, Xbox, Nintendo, mobile. */
  platformFamilies: number;
  favourites: number;
  targetsAcquired: number;
  retreats: number;
  debriefs: number;
  /** Debriefs filed on a Saturday and the Sunday right after it. */
  weekendOps: boolean;
}

export const EMPTY_STATS: PlayerStats = {
  missions: 0,
  owned: 0,
  targets: 0,
  started: 0,
  accomplished: 0,
  mastered: 0,
  coldCases: 0,
  platformFamilies: 0,
  favourites: 0,
  targetsAcquired: 0,
  retreats: 0,
  debriefs: 0,
  weekendOps: false,
};

export const MEDAL_TIERS = ["bronze", "silver", "gold"] as const;
export type MedalTier = (typeof MEDAL_TIERS)[number];

export interface Medal {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tier: MedalTier;
  readonly xp: number;
  /** How many of the measured thing it takes. */
  readonly target: number;
  readonly measure: (stats: PlayerStats) => number;
}

export const MEDALS = [
  {
    id: "first-contact",
    name: "First Contact",
    description: "Add your first game.",
    tier: "bronze",
    xp: 25,
    target: 1,
    measure: (stats) => stats.missions,
  },
  {
    id: "boots-on-the-ground",
    name: "Boots on the Ground",
    description: "Start playing a game from your collection.",
    tier: "bronze",
    xp: 25,
    target: 1,
    measure: (stats) => stats.started,
  },
  {
    id: "mission-accomplished",
    name: "Mission Accomplished",
    description: "Finish a game.",
    tier: "silver",
    xp: 50,
    target: 1,
    measure: (stats) => stats.accomplished,
  },
  {
    id: "ace",
    name: "Ace",
    description: "Finish 10 games.",
    tier: "gold",
    xp: 150,
    target: 10,
    measure: (stats) => stats.accomplished,
  },
  {
    id: "perfectionist",
    name: "Perfectionist",
    description: "Take a game to 100%.",
    tier: "gold",
    xp: 150,
    target: 1,
    measure: (stats) => stats.mastered,
  },
  {
    id: "cold-case",
    name: "Cold Case",
    description: "Finish a game that waited a year or more in your collection.",
    tier: "silver",
    xp: 75,
    target: 1,
    measure: (stats) => stats.coldCases,
  },
  {
    id: "armory",
    name: "Armory",
    description: "Own 25 games.",
    tier: "silver",
    xp: 50,
    target: 25,
    measure: (stats) => stats.owned,
  },
  {
    id: "platform-hopper",
    name: "Platform Hopper",
    description: "Own games on 3 kinds of platform.",
    tier: "silver",
    xp: 50,
    target: 3,
    measure: (stats) => stats.platformFamilies,
  },
  {
    id: "hall-of-fame",
    name: "Hall of Fame",
    description: "Mark 5 favourites.",
    tier: "bronze",
    xp: 25,
    target: 5,
    measure: (stats) => stats.favourites,
  },
  {
    id: "target-acquired",
    name: "Target Acquired",
    description: "Buy a game from your wishlist.",
    tier: "bronze",
    xp: 25,
    target: 1,
    measure: (stats) => stats.targetsAcquired,
  },
  {
    id: "weekend-ops",
    name: "Weekend Ops",
    description: "File debriefs on a Saturday and the Sunday after it.",
    tier: "silver",
    xp: 50,
    target: 1,
    measure: (stats) => (stats.weekendOps ? 1 : 0),
  },
  {
    id: "tactical-retreat",
    name: "Tactical Retreat",
    description: "Shelve a game. Knowing when to stop counts too.",
    tier: "bronze",
    xp: 15,
    target: 1,
    measure: (stats) => stats.retreats,
  },
  {
    id: "field-reporter",
    name: "Field Reporter",
    description: "File 25 debriefs.",
    tier: "silver",
    xp: 50,
    target: 25,
    measure: (stats) => stats.debriefs,
  },
] as const satisfies readonly Medal[];

export type MedalId = (typeof MEDALS)[number]["id"];

const MEDALS_BY_ID = new Map<string, Medal>(MEDALS.map((medal) => [medal.id, medal]));

export function medalById(id: string): Medal | undefined {
  return MEDALS_BY_ID.get(id);
}

export function medalProgress(
  medal: Medal,
  stats: PlayerStats,
): { current: number; target: number } {
  return { current: Math.min(medal.measure(stats), medal.target), target: medal.target };
}

export function isMedalEarned(medal: Medal, stats: PlayerStats): boolean {
  return medal.measure(stats) >= medal.target;
}

/** Medals the stats qualify for that the player hasn't been awarded yet. */
export function newlyEarnedMedals(stats: PlayerStats, unlocked: ReadonlySet<string>): Medal[] {
  return MEDALS.filter((medal) => !unlocked.has(medal.id) && isMedalEarned(medal, stats));
}
