import {
  allowedStatuses,
  awardsForDebrief,
  awardsForNewMission,
  finishThreshold,
  formatRelease,
  hasStarted,
  isFinished,
  isOwned,
  isReleased,
  isSameLocalDay,
  levelInfo,
  PRE_RELEASE_STATUSES,
  reconcileMission,
  totalXp,
  type Debrief,
  type DeletedMissionDto,
  type MissionDto,
  type MissionResultDto,
  type MissionStatus,
  type NewMission,
  type XpEventKind,
} from "@mission-complete/core";
import { and, desc, eq, isNotNull, max, sql, type SQL } from "drizzle-orm";
import type { CatalogProvider } from "../catalog/provider";
import type { Player } from "../context";
import type { Database, Executor } from "../db";
import { debriefs, games, missions, players, xpEvents } from "../db/schema";
import { ApiError, notFound } from "../errors";
import { refreshGames, resolveGame, type GameRow } from "./games";
import { grantRewards, lockPlayer } from "./rewards";

type MissionRow = typeof missions.$inferSelect;

/** What a mission has already been paid: milestones that pay once, and the last daily debrief reward. */
interface Ledger {
  claimed: Set<XpEventKind>;
  lastDebriefRewardAt: Date | null;
}

/** Kinds that can pay more than once, so they never count as claimed. */
const REPEATABLE: ReadonlySet<XpEventKind> = new Set(["progress", "debrief", "ribbon"]);

const MISSING = "That mission isn't in your hangar.";

const emptyLedger = (): Ledger => ({ claimed: new Set(), lastDebriefRewardAt: null });

async function ledgers(db: Executor, where: SQL | undefined): Promise<Map<string, Ledger>> {
  const rows = await db
    .select({ missionId: xpEvents.missionId, kind: xpEvents.kind, lastAt: max(xpEvents.createdAt) })
    .from(xpEvents)
    .where(and(isNotNull(xpEvents.missionId), where))
    .groupBy(xpEvents.missionId, xpEvents.kind);

  const result = new Map<string, Ledger>();
  for (const row of rows) {
    if (!row.missionId) continue;
    const ledger = result.get(row.missionId) ?? emptyLedger();
    if (!REPEATABLE.has(row.kind)) ledger.claimed.add(row.kind);
    if (row.kind === "debrief" && row.lastAt) ledger.lastDebriefRewardAt = new Date(row.lastAt);
    result.set(row.missionId, ledger);
  }
  return result;
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

function toMissionDto(mission: MissionRow, game: GameRow, ledger: Ledger): MissionDto {
  return {
    id: mission.id,
    game: {
      id: game.id,
      source: game.source,
      name: game.name,
      coverUrl: game.coverUrl,
      releaseYear: game.releaseYear,
      timeToBeatHours: game.timeToBeatHours,
      mainStoryHours: game.mainStoryHours,
      completionistHours: game.completionistHours,
      genres: game.genres,
      releaseDate: game.releaseDate,
      releasePrecision: game.releasePrecision,
      shutDown: game.shutDown,
    },
    platform: {
      id: mission.platformId,
      name: mission.platformName,
      family: mission.platformFamily,
    },
    format: mission.format,
    status: mission.status,
    endless: mission.endless ?? game.endless,
    progress: mission.progress,
    maxProgress: mission.maxProgress,
    hoursPlayed: mission.hoursPlayed,
    maxHoursPlayed: mission.maxHoursPlayed,
    rating: mission.rating,
    favourite: mission.favourite,
    claimed: [...ledger.claimed],
    acquiredAt: iso(mission.acquiredAt),
    startedAt: iso(mission.startedAt),
    accomplishedAt: iso(mission.accomplishedAt),
    lastDebriefRewardAt: iso(ledger.lastDebriefRewardAt),
    createdAt: mission.createdAt.toISOString(),
    updatedAt: mission.updatedAt.toISOString(),
  };
}

/**
 * The player's missions, most recently changed first. Saved copies of their games that are due a
 * refresh are brought up to date in the background, ready for the next time the list loads.
 */
export async function listMissions(
  db: Database,
  catalog: CatalogProvider,
  playerId: string,
  { now, background }: { now: Date; background: (task: Promise<unknown>) => void },
): Promise<MissionDto[]> {
  const rows = await db
    .select({ mission: missions, game: games })
    .from(missions)
    .innerJoin(games, eq(missions.gameId, games.id))
    .where(eq(missions.playerId, playerId))
    .orderBy(desc(missions.updatedAt));
  const ledgerByMission = await ledgers(db, eq(xpEvents.playerId, playerId));
  background(
    refreshGames(
      db,
      catalog,
      rows.map(({ game }) => game),
      now,
    ),
  );
  return rows.map(({ mission, game }) =>
    toMissionDto(mission, game, ledgerByMission.get(mission.id) ?? emptyLedger()),
  );
}

/**
 * Refuses a status the game doesn't allow: a game that isn't out can only be a target or a
 * pre-order, and an endless game can't be finished.
 */
function checkStatus(game: GameRow, status: MissionStatus, endless: boolean, now: Date): void {
  const released = isReleased(game, now);
  if (allowedStatuses({ released, endless }).includes(status)) return;
  if (!released) {
    const due = formatRelease(game);
    throw new ApiError(
      422,
      "not_released",
      `${game.name} isn't out yet${due && due !== "TBA" ? ` (it's due ${due})` : ""}. Track it as a target or a pre-order for now.`,
    );
  }
  throw new ApiError(
    422,
    "endless_game",
    `${game.name} is tracked as an endless game, so there's no finish to reach. Log your hours instead.`,
  );
}

interface RequestScope {
  player: Player;
  now: Date;
  timeZone: string;
}

export async function createMission(
  db: Database,
  catalog: CatalogProvider,
  input: NewMission,
  { player, now, timeZone }: RequestScope,
): Promise<MissionResultDto> {
  // Outside the transaction: this can call the catalog over the network.
  const game = await resolveGame(db, catalog, input.gameId, now);
  const platform = game.platforms.find((candidate) => candidate.id === input.platformId);
  if (!platform) {
    throw new ApiError(422, "unknown_platform", `${game.name} isn't listed on that platform.`);
  }
  const endless = input.endless ?? game.endless;
  const state = reconcileMission(input, { threshold: finishThreshold(game), endless });
  // Both the status asked for and the one it becomes: progress can start a game, and an endless
  // game turns a finish into active.
  for (const status of new Set([input.status, state.status])) {
    checkStatus(game, status, endless, now);
  }
  const started = hasStarted(state);

  return db.transaction(async (tx) => {
    const xpBefore = await lockPlayer(tx, player);
    const [mission] = await tx
      .insert(missions)
      .values({
        playerId: player.id,
        gameId: game.id,
        platformId: platform.id,
        platformName: platform.name,
        platformFamily: platform.family,
        format: isOwned(state.status) ? input.format : null,
        status: state.status,
        endless: input.endless ?? null,
        progress: state.progress,
        maxProgress: state.progress,
        favourite: input.favourite,
        acquiredAt: isOwned(state.status) ? now : null,
        startedAt: started ? now : null,
        accomplishedAt: isFinished(state.status) ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning();
    if (!mission) {
      throw new ApiError(
        409,
        "already_tracked",
        `${game.name} on ${platform.name} is already in your hangar.`,
      );
    }

    const awards = awardsForNewMission(state);
    const rewards = await grantRewards(tx, {
      playerId: player.id,
      missionId: mission.id,
      awards,
      xpBefore,
      now,
      timeZone,
    });
    const ledger: Ledger = {
      claimed: new Set(awards.map((award) => award.kind).filter((kind) => !REPEATABLE.has(kind))),
      lastDebriefRewardAt: null,
    };
    return { mission: toMissionDto(mission, game, ledger), rewards };
  });
}

export async function debriefMission(
  db: Database,
  catalog: CatalogProvider,
  missionId: string,
  input: Debrief,
  { player, now, timeZone }: RequestScope,
): Promise<MissionResultDto> {
  // Starting a game checks its release date, which moves while a game is upcoming: bring an old
  // copy of the game up to date first. Outside the transaction, since it can call the catalog.
  if (input.status !== undefined || input.progress !== undefined) {
    const [target] = await db
      .select({ gameId: missions.gameId, status: missions.status })
      .from(missions)
      .where(and(eq(missions.id, missionId), eq(missions.playerId, player.id)));
    if (target && PRE_RELEASE_STATUSES.includes(target.status)) {
      await resolveGame(db, catalog, target.gameId, now);
    }
  }

  return db.transaction(async (tx) => {
    const xpBefore = await lockPlayer(tx, player);
    const [found] = await tx
      .select({ mission: missions, game: games })
      .from(missions)
      .innerJoin(games, eq(missions.gameId, games.id))
      .where(and(eq(missions.id, missionId), eq(missions.playerId, player.id)));
    if (!found) throw notFound(MISSING);
    const { mission, game } = found;

    if (input.status === "wishlist" && mission.status !== "wishlist") {
      throw new ApiError(
        422,
        "already_owned",
        "Owned games can't go back on the wishlist. Remove the mission instead.",
      );
    }

    const ledger =
      (await ledgers(tx, eq(xpEvents.missionId, mission.id))).get(mission.id) ?? emptyLedger();
    const endless = input.endless ?? mission.endless ?? game.endless;
    const after = reconcileMission(
      { status: input.status ?? mission.status, progress: input.progress ?? mission.progress },
      { threshold: finishThreshold(game), endless },
    );
    // A game can keep a status it already has: only new ones are checked, as asked and as kept.
    for (const status of new Set([input.status ?? mission.status, after.status])) {
      if (status !== mission.status) checkStatus(game, status, endless, now);
    }
    const hoursPlayed = input.hoursPlayed !== undefined ? input.hoursPlayed : mission.hoursPlayed;
    // Only reports count as debriefs: a new status, progress or hours, or a field note. Starring
    // or rating a game just updates it, so a quick star can't be tapped into achievements.
    const reported =
      after.status !== mission.status ||
      after.progress !== mission.progress ||
      hoursPlayed !== mission.hoursPlayed ||
      Boolean(input.note);
    const awards = awardsForDebrief({
      before: {
        status: mission.status,
        progress: mission.progress,
        maxProgress: mission.maxProgress,
        hoursPlayed: mission.hoursPlayed,
        maxHoursPlayed: mission.maxHoursPlayed,
        acquiredAt: mission.acquiredAt,
      },
      after: { ...after, hoursPlayed, endless },
      claimed: ledger.claimed,
      debriefedToday: isSameLocalDay(ledger.lastDebriefRewardAt, now, timeZone),
      timeToBeatHours: game.timeToBeatHours,
      now,
    });

    const owned = isOwned(after.status);
    const [updated] = await tx
      .update(missions)
      .set({
        status: after.status,
        endless: input.endless ?? mission.endless,
        progress: after.progress,
        maxProgress: Math.max(mission.maxProgress, after.progress),
        hoursPlayed,
        maxHoursPlayed: Math.max(mission.maxHoursPlayed, hoursPlayed ?? 0),
        rating: input.rating !== undefined ? input.rating : mission.rating,
        favourite: input.favourite ?? mission.favourite,
        format: owned ? (input.format !== undefined ? input.format : mission.format) : null,
        acquiredAt: mission.acquiredAt ?? (owned ? now : null),
        startedAt: mission.startedAt ?? (hasStarted(after) ? now : null),
        accomplishedAt: mission.accomplishedAt ?? (isFinished(after.status) ? now : null),
        updatedAt: now,
      })
      .where(eq(missions.id, mission.id))
      .returning();
    if (!updated) throw notFound(MISSING);

    // Written before the rewards, because the achievement rules count debriefs.
    const [debrief] = reported
      ? await tx
          .insert(debriefs)
          .values({
            missionId: mission.id,
            playerId: player.id,
            statusBefore: mission.status,
            statusAfter: after.status,
            progressBefore: mission.progress,
            progressAfter: after.progress,
            note: input.note || null,
            xpAwarded: totalXp(awards),
            createdAt: now,
          })
          .returning({ id: debriefs.id })
      : [];

    const rewards = await grantRewards(tx, {
      playerId: player.id,
      missionId: mission.id,
      awards,
      xpBefore,
      now,
      timeZone,
    });
    if (debrief && rewards.achievements.length > 0) {
      await tx
        .update(debriefs)
        .set({ xpAwarded: rewards.xpGained })
        .where(eq(debriefs.id, debrief.id));
    }

    for (const award of awards) {
      if (!REPEATABLE.has(award.kind)) ledger.claimed.add(award.kind);
      if (award.kind === "debrief") ledger.lastDebriefRewardAt = now;
    }
    return { mission: toMissionDto(updated, game, ledger), rewards };
  });
}

/** Removes a mission along with the XP it earned. Achievements stay: they're never taken back. */
export async function deleteMission(
  db: Database,
  missionId: string,
  player: Player,
): Promise<DeletedMissionDto> {
  return db.transaction(async (tx) => {
    await lockPlayer(tx, player);
    const [deleted] = await tx
      .delete(missions)
      .where(and(eq(missions.id, missionId), eq(missions.playerId, player.id)))
      .returning({ id: missions.id });
    if (!deleted) throw notFound(MISSING);

    // The mission's XP events went with it, so the ledger's sum is the player's new total.
    const [ledger] = await tx
      .select({ xp: sql<number>`coalesce(sum(${xpEvents.amount}), 0)`.mapWith(Number) })
      .from(xpEvents)
      .where(eq(xpEvents.playerId, player.id));
    const xp = ledger?.xp ?? 0;
    await tx.update(players).set({ xp }).where(eq(players.id, player.id));
    return { level: levelInfo(xp) };
  });
}
