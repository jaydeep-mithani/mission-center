/** What the IGDB catalog and its intel share. */

export const IMAGE_URL = "https://images.igdb.com/igdb/image/upload";

/**
 * IGDB game types (ids from /v4/game_types) that aren't games of their own: DLC, expansions,
 * bundles, mods, episodes, seasons, forks, packs and add-ons, and updates. Remakes, remasters,
 * ports and standalone expansions stay, because players own them as games.
 */
const EXCLUDED_GAME_TYPES = new Set([1, 2, 3, 5, 6, 7, 12, 13, 14]);

/** The opposite, for queries: main games, standalone expansions, remakes, remasters, expanded games and ports. */
export const OWN_GAME_TYPES = "(0,4,8,9,10,11)";

/** A game of its own with at least one platform, since every mission is on a platform. */
export function isTrackable(game: { game_type?: number; platforms?: unknown[] }): boolean {
  const ownGame = game.game_type === undefined || !EXCLUDED_GAME_TYPES.has(game.game_type);
  return ownGame && (game.platforms?.length ?? 0) > 0;
}
