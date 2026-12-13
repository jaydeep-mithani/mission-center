import {
  genresCovered,
  genresOf,
  hasWeekendPair,
  localDateKey,
  longestStreak,
  type Genre,
  type PlayerStats,
  type XpEventKind,
} from "@mission-complete/core";
import { and, count, eq, inArray } from "drizzle-orm";
import type { Executor } from "../db";
import { debriefs, games, missions, xpEvents } from "../db/schema";

const COUNTED_KINDS = [
  "platinum",
  "cold_case",
  "target_acquired",
  "tactical_retreat",
] as const satisfies XpEventKind[];

/** Works out the numbers the achievement rules look at, from a player's missions and history. */
export async function playerStats(
  db: Executor,
  playerId: string,
  timeZone: string,
): Promise<PlayerStats> {
  const rows = await db
    .select({
      status: missions.status,
      endless: missions.endless,
      guessedEndless: games.endless,
      platformFamily: missions.platformFamily,
      favourite: missions.favourite,
      rating: missions.rating,
      hoursPlayed: missions.hoursPlayed,
      startedAt: missions.startedAt,
      accomplishedAt: missions.accomplishedAt,
      genres: games.genres,
      timeToBeatHours: games.timeToBeatHours,
    })
    .from(missions)
    .innerJoin(games, eq(missions.gameId, games.id))
    .where(eq(missions.playerId, playerId));

  const kindRows = await db
    .select({ kind: xpEvents.kind, total: count() })
    .from(xpEvents)
    .where(and(eq(xpEvents.playerId, playerId), inArray(xpEvents.kind, COUNTED_KINDS)))
    .groupBy(xpEvents.kind);
  const kinds = new Map(kindRows.map((row) => [row.kind, row.total]));

  // Weekend Ops and the streak achievements work on the days, in the player's own time zone.
  const debriefRows = await db
    .select({ createdAt: debriefs.createdAt })
    .from(debriefs)
    .where(eq(debriefs.playerId, playerId));
  const debriefDays = debriefRows.map((row) => localDateKey(row.createdAt, timeZone));

  const owned = rows.filter((row) => row.status !== "wishlist");
  // A finished game keeps counting if it's set back to active later, like a replay.
  const finished = rows.filter((row) => row.accomplishedAt !== null);
  const finishedGenres = finished.map((row) => genresOf(row.genres));
  const genresOfActive = rows
    .filter((row) => row.status === "active")
    .flatMap((row) => genresOf(row.genres));
  const shelved = rows.filter((row) => row.status === "shelved").length;
  const endless = owned.filter((row) => row.endless ?? row.guessedEndless);

  return {
    missions: rows.length,
    owned: owned.length,
    targets: rows.length - owned.length,
    started: rows.filter((row) => row.startedAt !== null).length,
    accomplished: finished.length,
    // Only games taken to 100% while tracked: adding a game as platinum doesn't count.
    platinum: kinds.get("platinum") ?? 0,
    coldCases: kinds.get("cold_case") ?? 0,
    longestFinishHours: Math.max(0, ...finished.map((row) => row.timeToBeatHours ?? 0)),
    hoursPlayed: rows.reduce((sum, row) => sum + (row.hoursPlayed ?? 0), 0),
    endlessGames: endless.length,
    endlessStarted: endless.filter((row) => row.startedAt !== null || (row.hoursPlayed ?? 0) > 0)
      .length,
    endlessHours: Math.max(0, ...endless.map((row) => row.hoursPlayed ?? 0)),
    finishedGenres: unique(finishedGenres.flat()),
    genresCovered: genresCovered(finishedGenres),
    activeGenres: unique(genresOfActive),
    platformFamilies: new Set(owned.map((row) => row.platformFamily)).size,
    favourites: rows.filter((row) => row.favourite).length,
    rated: rows.filter((row) => row.rating !== null).length,
    targetsAcquired: kinds.get("target_acquired") ?? 0,
    retreats: Math.max(kinds.get("tactical_retreat") ?? 0, shelved),
    debriefs: debriefRows.length,
    weekendOps: hasWeekendPair(debriefDays),
    longestStreak: longestStreak(debriefDays),
  };
}

function unique(genres: readonly Genre[]): Genre[] {
  return [...new Set(genres)];
}
