export interface Rank {
  readonly id: string;
  readonly title: string;
  /** The level at which a player is promoted to this rank. */
  readonly minLevel: number;
}

export const RANKS = [
  { id: "recruit", title: "Recruit", minLevel: 1 },
  { id: "cadet", title: "Cadet", minLevel: 3 },
  { id: "specialist", title: "Specialist", minLevel: 5 },
  { id: "lieutenant", title: "Lieutenant", minLevel: 8 },
  { id: "captain", title: "Captain", minLevel: 12 },
  { id: "major", title: "Major", minLevel: 16 },
  { id: "colonel", title: "Colonel", minLevel: 20 },
  { id: "commander", title: "Commander", minLevel: 25 },
  { id: "legend", title: "Legend", minLevel: 30 },
] as const satisfies readonly Rank[];

/** Total XP needed to reach a level. Each level costs 100 XP more than the last: 0, 100, 300, 600… */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 50 * n * (n - 1);
}

export function levelForXp(xp: number): number {
  const total = Math.max(0, Math.floor(xp));
  // Solves 50·n·(n − 1) ≤ xp for n, then corrects for floating-point drift at exact thresholds.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + total / 12.5)) / 2));
  while (xpForLevel(level + 1) <= total) level += 1;
  while (level > 1 && xpForLevel(level) > total) level -= 1;
  return level;
}

export function rankForLevel(level: number): Rank {
  let current: Rank = RANKS[0];
  for (const rank of RANKS) {
    if (level >= rank.minLevel) current = rank;
  }
  return current;
}

export interface LevelInfo {
  xp: number;
  level: number;
  rank: Rank;
  nextRank: Rank | null;
  /** Total XP at which the current level started. */
  levelStartXp: number;
  /** Total XP needed for the next level. */
  nextLevelXp: number;
  /** How far through the current level the player is, from 0 to 1. */
  progress: number;
}

export function levelInfo(xp: number): LevelInfo {
  const total = Math.max(0, Math.floor(xp));
  const level = levelForXp(total);
  const levelStartXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  return {
    xp: total,
    level,
    rank: rankForLevel(level),
    nextRank: RANKS.find((rank) => rank.minLevel > level) ?? null,
    levelStartXp,
    nextLevelXp,
    progress: (total - levelStartXp) / (nextLevelXp - levelStartXp),
  };
}
