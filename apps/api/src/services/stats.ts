import {
  hasWeekendPair,
  localDateKey,
  type PlayerStats,
  type XpEventKind,
} from "@mission-complete/core";
import { and, count, eq, inArray } from "drizzle-orm";
import type { Executor } from "../db";
import { debriefs, missions, xpEvents } from "../db/schema";

const COUNTED_KINDS = [
  "mastered",
  "cold_case",
  "target_acquired",
  "tactical_retreat",
] as const satisfies XpEventKind[];

/** Works out the numbers the medal rules look at, from a player's missions and history. */
export async function playerStats(
  db: Executor,
  playerId: string,
  timeZone: string,
  unlockedMedals: ReadonlySet<string>,
): Promise<PlayerStats> {
  const rows = await db
    .select({
      status: missions.status,
      platformFamily: missions.platformFamily,
      favourite: missions.favourite,
      startedAt: missions.startedAt,
      accomplishedAt: missions.accomplishedAt,
    })
    .from(missions)
    .where(eq(missions.playerId, playerId));

  const kindRows = await db
    .select({ kind: xpEvents.kind, total: count() })
    .from(xpEvents)
    .where(and(eq(xpEvents.playerId, playerId), inArray(xpEvents.kind, COUNTED_KINDS)))
    .groupBy(xpEvents.kind);
  const kinds = new Map(kindRows.map((row) => [row.kind, row.total]));

  const [debriefCount] = await db
    .select({ total: count() })
    .from(debriefs)
    .where(eq(debriefs.playerId, playerId));

  // Only worth the query while the medal is still out there.
  let weekendOps = unlockedMedals.has("weekend-ops");
  if (!weekendOps) {
    const dates = await db
      .select({ createdAt: debriefs.createdAt })
      .from(debriefs)
      .where(eq(debriefs.playerId, playerId));
    weekendOps = hasWeekendPair(dates.map((row) => localDateKey(row.createdAt, timeZone)));
  }

  const owned = rows.filter((row) => row.status !== "wishlist");
  const shelved = rows.filter((row) => row.status === "shelved").length;
  return {
    missions: rows.length,
    owned: owned.length,
    targets: rows.length - owned.length,
    started: rows.filter((row) => row.startedAt !== null).length,
    accomplished: rows.filter((row) => row.accomplishedAt !== null).length,
    // Only games taken to 100% while tracked: adding a game as already complete doesn't count.
    mastered: kinds.get("mastered") ?? 0,
    coldCases: kinds.get("cold_case") ?? 0,
    platformFamilies: new Set(owned.map((row) => row.platformFamily)).size,
    favourites: rows.filter((row) => row.favourite).length,
    targetsAcquired: kinds.get("target_acquired") ?? 0,
    retreats: Math.max(kinds.get("tactical_retreat") ?? 0, shelved),
    debriefs: debriefCount?.total ?? 0,
    weekendOps,
  };
}
