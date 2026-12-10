import { MEDALS, medalProgress, type MedalTier, type PlayerStats } from "./medals";

export interface Objective {
  medalId: string;
  name: string;
  description: string;
  tier: MedalTier;
  xp: number;
  current: number;
  target: number;
}

/**
 * The unearned medals the player is closest to, so the app can always answer "what's next?"
 * right after a reward. Medals with some progress come first.
 */
export function nextObjectives(
  stats: PlayerStats,
  unlocked: ReadonlySet<string>,
  limit = 3,
): Objective[] {
  return MEDALS.filter((medal) => !unlocked.has(medal.id))
    .map((medal) => ({ medal, ...medalProgress(medal, stats) }))
    .filter(({ current, target }) => current < target)
    .sort(
      (a, b) =>
        b.current / b.target - a.current / a.target ||
        a.target - a.current - (b.target - b.current),
    )
    .slice(0, limit)
    .map(({ medal, current, target }) => ({
      medalId: medal.id,
      name: medal.name,
      description: medal.description,
      tier: medal.tier,
      xp: medal.xp,
      current,
      target,
    }));
}
