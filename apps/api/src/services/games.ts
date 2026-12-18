import { isReleased, type CatalogGame } from "@mission-complete/core";
import { eq, inArray } from "drizzle-orm";
import type { CatalogProvider } from "../catalog/provider";
import type { Executor } from "../db";
import { games } from "../db/schema";
import { notFound } from "../errors";

export type GameRow = typeof games.$inferSelect;

/** How long a saved copy of a game is trusted before it's refreshed from the catalog. */
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** Upcoming games change more: dates slip, or get set. */
const UPCOMING_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;
/** How many saved games one refresh looks up, so it stays small for the catalog and the Worker. */
const REFRESH_BATCH = 50;

/** Whether a saved copy of a game is old enough to refresh from the catalog. */
function isDue(saved: GameRow, now: Date): boolean {
  const maxAge = isReleased(saved, now) ? REFRESH_AFTER_MS : UPCOMING_REFRESH_AFTER_MS;
  return now.getTime() - saved.syncedAt.getTime() >= maxAge;
}

/** What a saved copy of a game keeps from the catalog. */
function savedCopy(game: CatalogGame, now: Date) {
  return {
    source: game.source,
    name: game.name,
    slug: game.slug,
    coverUrl: game.coverUrl,
    releaseYear: game.releaseYear,
    platforms: game.platforms,
    genres: game.genres,
    timeToBeatHours: game.timeToBeatHours,
    mainStoryHours: game.mainStoryHours,
    completionistHours: game.completionistHours,
    releaseDate: game.releaseDate,
    releasePrecision: game.releasePrecision,
    modes: game.modes,
    endless: game.endless,
    shutDown: game.shutDown,
    syncedAt: now,
  };
}

/**
 * Returns the game, saving a copy from the catalog the first time a player adds it. Missions keep
 * working from the saved copy if the catalog is down.
 */
export async function resolveGame(
  db: Executor,
  catalog: CatalogProvider,
  gameId: string,
  now: Date,
): Promise<GameRow> {
  const [saved] = await db.select().from(games).where(eq(games.id, gameId));
  if (saved && !isDue(saved, now)) return saved;

  let fresh;
  try {
    fresh = await catalog.getGame(gameId);
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
  if (!fresh) {
    if (saved) return saved;
    throw notFound("That game isn't in the catalog.");
  }

  const values = savedCopy(fresh, now);
  const [row] = await db
    .insert(games)
    .values({ id: fresh.id, ...values })
    .onConflictDoUpdate({ target: games.id, set: values })
    .returning();
  if (!row) throw new Error(`Couldn't save ${fresh.id}.`);
  return row;
}

/**
 * Brings old saved copies of games up to date in one catalog lookup, so news like a game's servers
 * shutting down reaches games players added long ago. Runs after the hangar loads, which shows
 * the news the next time. Games the catalog no longer has keep their saved copy, and are checked
 * again when they're next due.
 */
export async function refreshGames(
  db: Executor,
  catalog: CatalogProvider,
  saved: readonly GameRow[],
  now: Date,
): Promise<void> {
  const due = [...new Map(saved.map((game) => [game.id, game])).values()]
    .filter((game) => isDue(game, now))
    .slice(0, REFRESH_BATCH)
    .map((game) => game.id);
  if (due.length === 0) return;

  const found = await catalog.getGames(due);
  for (const game of found) {
    await db.update(games).set(savedCopy(game, now)).where(eq(games.id, game.id));
  }
  const missing = due.filter((id) => !found.some((game) => game.id === id));
  if (missing.length > 0) {
    await db.update(games).set({ syncedAt: now }).where(inArray(games.id, missing));
  }
}
