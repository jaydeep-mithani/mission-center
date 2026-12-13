import type { CatalogGame, TrendingGameDto } from "@mission-complete/core";

/** Search ideas for when the catalog can't say what players are looking up. */
export const SEARCH_EXAMPLES = ["Zelda", "Elden Ring", "Hades", "Halo"];

/**
 * What to suggest under the search box: the games players are looking up on IGDB right now,
 * or a few examples when the catalog can't say. Nothing while it's still asking, so the
 * examples don't flash up and get swapped out.
 */
export function searchIdeas(
  trending: TrendingGameDto[] | undefined,
  loading: boolean,
): { heading: "Trending" | "Try"; ideas: string[] } {
  if (trending && trending.length > 0) {
    return { heading: "Trending", ideas: trending.map((game) => game.name) };
  }
  return { heading: "Try", ideas: loading ? [] : SEARCH_EXAMPLES };
}

/** A list's pages as one list. Rankings move between pages, so a game keeps its first place. */
export function mergeShelfPages(pages: readonly { games: CatalogGame[] }[]): CatalogGame[] {
  const seen = new Set<string>();
  const games: CatalogGame[] = [];
  for (const game of pages.flatMap((page) => page.games)) {
    if (seen.has(game.id)) continue;
    seen.add(game.id);
    games.push(game);
  }
  return games;
}
