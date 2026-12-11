import { levelInfo, nextObjectives, type ProfileDto } from "@mission-complete/core";
import { asc, desc, eq } from "drizzle-orm";
import type { Player } from "../context";
import type { Database } from "../db";
import { games, missions, playerMedals, players, xpEvents } from "../db/schema";
import { playerStats } from "./stats";

const RECENT_XP_LIMIT = 25;

/** The player's service record: level, rank, stats, medals, what to aim for next, and recent XP. */
export async function getProfile(
  db: Database,
  player: Player,
  timeZone: string,
): Promise<ProfileDto> {
  await db
    .insert(players)
    .values({ id: player.id, callsign: player.callsign })
    .onConflictDoNothing();
  const [row] = await db
    .select({ callsign: players.callsign, xp: players.xp })
    .from(players)
    .where(eq(players.id, player.id));

  const medals = await db
    .select({ id: playerMedals.medalId, unlockedAt: playerMedals.unlockedAt })
    .from(playerMedals)
    .where(eq(playerMedals.playerId, player.id))
    .orderBy(asc(playerMedals.unlockedAt));
  const unlocked = new Set(medals.map((medal) => medal.id));
  const stats = await playerStats(db, player.id, timeZone, unlocked);

  const recent = await db
    .select({
      id: xpEvents.id,
      kind: xpEvents.kind,
      amount: xpEvents.amount,
      label: xpEvents.label,
      createdAt: xpEvents.createdAt,
      gameName: games.name,
    })
    .from(xpEvents)
    .leftJoin(missions, eq(xpEvents.missionId, missions.id))
    .leftJoin(games, eq(missions.gameId, games.id))
    .where(eq(xpEvents.playerId, player.id))
    .orderBy(desc(xpEvents.id))
    .limit(RECENT_XP_LIMIT);

  return {
    callsign: row?.callsign ?? player.callsign,
    level: levelInfo(row?.xp ?? 0),
    stats,
    medals: medals.map((medal) => ({ id: medal.id, unlockedAt: medal.unlockedAt.toISOString() })),
    objectives: nextObjectives(stats, unlocked),
    recentXp: recent.map((event) => ({
      id: String(event.id),
      kind: event.kind,
      amount: event.amount,
      label: event.label,
      gameName: event.gameName,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}
