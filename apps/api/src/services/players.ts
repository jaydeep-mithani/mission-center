import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { debriefs, missions, playerAchievements, players, xpEvents } from "../db/schema";

/** What happened to a player's progress when it was offered to another user. */
export type TransferOutcome = "moved" | "kept" | "none";

/**
 * Gives one user's progress to another: a guest's to the account they sign in with, or, in local
 * development, the single player from before accounts to the first user created.
 *
 * An account that already has progress keeps its own, and returns "kept": the other player's
 * progress stays where it is, to be deleted with its user. Returns "none" when there's nothing to
 * move.
 */
export async function transferPlayer(
  db: Database,
  fromId: string,
  to: { id: string; name: string },
): Promise<TransferOutcome> {
  if (fromId === to.id) return "none";

  return db.transaction(async (tx) => {
    const [source] = await tx.select().from(players).where(eq(players.id, fromId));
    if (!source) return "none";

    const [target] = await tx.select({ xp: players.xp }).from(players).where(eq(players.id, to.id));
    if (target) {
      const [mission] = await tx
        .select({ id: missions.id })
        .from(missions)
        .where(eq(missions.playerId, to.id))
        .limit(1);
      if (target.xp > 0 || mission) return "kept";
    }

    // The new player row has to exist before anything points at it.
    const row = { callsign: to.name, xp: source.xp, createdAt: source.createdAt };
    await tx
      .insert(players)
      .values({ id: to.id, ...row })
      .onConflictDoUpdate({ target: players.id, set: row });
    const moved = { playerId: to.id };
    await tx.update(missions).set(moved).where(eq(missions.playerId, fromId));
    await tx.update(debriefs).set(moved).where(eq(debriefs.playerId, fromId));
    await tx.update(xpEvents).set(moved).where(eq(xpEvents.playerId, fromId));
    await tx.update(playerAchievements).set(moved).where(eq(playerAchievements.playerId, fromId));
    await tx.delete(players).where(eq(players.id, fromId));
    return "moved";
  });
}
