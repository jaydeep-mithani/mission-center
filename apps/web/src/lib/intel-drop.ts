import { stableHash, type MissionDto, type Tidbit } from "@mission-complete/core";

/**
 * HQ's intel drop: one fact a day about a game in the player's hangar. The pick depends only on
 * the day and the games, so it holds still all day and changes at midnight.
 */

/** Today's game. A game tracked on two platforms counts once. */
export function intelDropMission(missions: readonly MissionDto[], dateKey: string) {
  const byGame = new Map<string, MissionDto>();
  for (const mission of missions) {
    if (!byGame.has(mission.game.id)) byGame.set(mission.game.id, mission);
  }
  const games = [...byGame.values()].sort((a, b) => a.game.id.localeCompare(b.game.id));
  return games[stableHash(dateKey) % games.length] ?? null;
}

/** Today's fact about it, from its three most surprising. */
export function intelDropTidbit(tidbits: readonly Tidbit[], dateKey: string, gameId: string) {
  const best = tidbits.slice(0, 3);
  return best[stableHash(`${dateKey}:${gameId}`) % best.length] ?? null;
}
