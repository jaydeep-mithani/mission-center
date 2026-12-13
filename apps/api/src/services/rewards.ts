import {
  levelInfo,
  newlyEarnedMedals,
  nextObjectives,
  totalXp,
  type RewardsDto,
  type XpAward,
} from "@mission-complete/core";
import { eq } from "drizzle-orm";
import type { Player } from "../context";
import type { Executor } from "../db";
import { playerMedals, players, xpEvents } from "../db/schema";
import { playerStats } from "./stats";

/**
 * Creates the player on first use, then locks their row for the rest of the transaction. Every
 * change to a player's XP goes through this lock, so two requests at once can't pay a reward twice.
 * Returns the player's XP before the change.
 */
export async function lockPlayer(tx: Executor, player: Player): Promise<number> {
  await tx
    .insert(players)
    .values({ id: player.id, callsign: player.callsign })
    .onConflictDoNothing();
  const [row] = await tx
    .select({ xp: players.xp })
    .from(players)
    .where(eq(players.id, player.id))
    .for("update");
  return row?.xp ?? 0;
}

interface GrantInput {
  playerId: string;
  /** The mission the awards are for. */
  missionId: string;
  awards: XpAward[];
  xpBefore: number;
  now: Date;
  timeZone: string;
}

/**
 * Records the awards in the XP ledger, then checks for new medals, which pay XP of their own.
 * Call inside a transaction, after lockPlayer.
 */
export async function grantRewards(tx: Executor, input: GrantInput): Promise<RewardsDto> {
  const { playerId, awards, now } = input;
  if (awards.length > 0) {
    await tx.insert(xpEvents).values(
      awards.map((award) => ({
        playerId,
        missionId: input.missionId,
        kind: award.kind,
        amount: award.amount,
        label: award.label,
        createdAt: now,
      })),
    );
  }

  const unlockedRows = await tx
    .select({ medalId: playerMedals.medalId })
    .from(playerMedals)
    .where(eq(playerMedals.playerId, playerId));
  const unlocked = new Set(unlockedRows.map((row) => row.medalId));
  const stats = await playerStats(tx, playerId, input.timeZone, unlocked);
  const medals = newlyEarnedMedals(stats, unlocked);

  if (medals.length > 0) {
    await tx
      .insert(playerMedals)
      .values(medals.map((medal) => ({ playerId, medalId: medal.id, unlockedAt: now })));
    await tx.insert(xpEvents).values(
      medals.map((medal) => ({
        playerId,
        missionId: null,
        kind: "medal" as const,
        amount: medal.xp,
        label: `Medal: ${medal.name}`,
        createdAt: now,
      })),
    );
    for (const medal of medals) unlocked.add(medal.id);
  }

  const xpGained = totalXp(awards) + medals.reduce((sum, medal) => sum + medal.xp, 0);
  const xpAfter = input.xpBefore + xpGained;
  if (xpGained !== 0) {
    await tx.update(players).set({ xp: xpAfter }).where(eq(players.id, playerId));
  }

  return {
    awards,
    medals: medals.map(({ id, name, description, tier, xp }) => ({
      id,
      name,
      description,
      tier,
      xp,
    })),
    xpGained,
    before: levelInfo(input.xpBefore),
    after: levelInfo(xpAfter),
    objectives: nextObjectives(stats, unlocked),
  };
}
