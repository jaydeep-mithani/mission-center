import { isReleased } from "@mission-complete/core";
import { eq } from "drizzle-orm";
import type { CatalogProvider } from "../catalog/provider";
import type { Executor } from "../db";
import { games } from "../db/schema";
import { notFound } from "../errors";

export type GameRow = typeof games.$inferSelect;

/** How long a saved copy of a game is trusted before it's refreshed from the catalog. */
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** Upcoming games change more: dates slip, or get set. */
const UPCOMING_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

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
  const maxAge = saved && !isReleased(saved, now) ? UPCOMING_REFRESH_AFTER_MS : REFRESH_AFTER_MS;
  if (saved && now.getTime() - saved.syncedAt.getTime() < maxAge) return saved;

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

  const values = {
    source: fresh.source,
    name: fresh.name,
    slug: fresh.slug,
    coverUrl: fresh.coverUrl,
    releaseYear: fresh.releaseYear,
    platforms: fresh.platforms,
    genres: fresh.genres,
    timeToBeatHours: fresh.timeToBeatHours,
    mainStoryHours: fresh.mainStoryHours,
    completionistHours: fresh.completionistHours,
    releaseDate: fresh.releaseDate,
    releasePrecision: fresh.releasePrecision,
    modes: fresh.modes,
    endless: fresh.endless,
    syncedAt: now,
  };
  const [row] = await db
    .insert(games)
    .values({ id: fresh.id, ...values })
    .onConflictDoUpdate({ target: games.id, set: values })
    .returning();
  if (!row) throw new Error(`Couldn't save ${fresh.id}.`);
  return row;
}
