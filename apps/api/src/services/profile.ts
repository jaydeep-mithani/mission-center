import {
  addDays,
  daysFrom,
  levelInfo,
  localDateKey,
  nextAchievements,
  startOfWeek,
  type ActivityWeekDto,
  type ProfileDto,
} from "@mission-complete/core";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import type { Player } from "../context";
import type { Database } from "../db";
import { debriefs, games, missions, playerAchievements, players, xpEvents } from "../db/schema";
import { playerStats } from "./stats";

const RECENT_XP_LIMIT = 25;
const ACTIVITY_WEEKS = 12;

/** XP and debriefs for each of the last 12 weeks, in the player's time zone, oldest first. */
async function weeklyActivity(
  db: Database,
  playerId: string,
  now: Date,
  timeZone: string,
): Promise<ActivityWeekDto[]> {
  const first = addDays(startOfWeek(localDateKey(now, timeZone)), -7 * (ACTIVITY_WEEKS - 1));
  // A day early, since the player's Monday can start the day before in UTC.
  const since = new Date(Date.parse(`${addDays(first, -1)}T00:00:00Z`));
  const weeks = Array.from({ length: ACTIVITY_WEEKS }, (_, index) => ({
    week: addDays(first, index * 7),
    xp: 0,
    debriefs: 0,
  }));
  const weekOf = (instant: Date) =>
    weeks[Math.floor(daysFrom(first, localDateKey(instant, timeZone)) / 7)];

  const [xpRows, debriefRows] = await Promise.all([
    db
      .select({ amount: xpEvents.amount, createdAt: xpEvents.createdAt })
      .from(xpEvents)
      .where(and(eq(xpEvents.playerId, playerId), gte(xpEvents.createdAt, since))),
    db
      .select({ createdAt: debriefs.createdAt })
      .from(debriefs)
      .where(and(eq(debriefs.playerId, playerId), gte(debriefs.createdAt, since))),
  ]);
  for (const row of xpRows) {
    const week = weekOf(row.createdAt);
    if (week) week.xp += row.amount;
  }
  for (const row of debriefRows) {
    const week = weekOf(row.createdAt);
    if (week) week.debriefs += 1;
  }
  return weeks;
}

/**
 * The player's service record: level, rank, stats, achievements, what to aim for next, recent
 * XP, and the last few weeks of play.
 */
export async function getProfile(
  db: Database,
  player: Player,
  now: Date,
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

  const achievements = await db
    .select({ id: playerAchievements.achievementId, unlockedAt: playerAchievements.unlockedAt })
    .from(playerAchievements)
    .where(eq(playerAchievements.playerId, player.id))
    .orderBy(asc(playerAchievements.unlockedAt));
  const unlocked = new Set(achievements.map((achievement) => achievement.id));
  const stats = await playerStats(db, player.id, timeZone);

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
    achievements: achievements.map(({ id, unlockedAt }) => ({
      id,
      unlockedAt: unlockedAt.toISOString(),
    })),
    next: nextAchievements(stats, unlocked),
    recentXp: recent.map((event) => ({
      id: String(event.id),
      kind: event.kind,
      amount: event.amount,
      label: event.label,
      gameName: event.gameName,
      createdAt: event.createdAt.toISOString(),
    })),
    activity: await weeklyActivity(db, player.id, now, timeZone),
  };
}
