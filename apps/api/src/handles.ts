import { HANDLE_MAX, handleFromName, handleProblem } from "@mission-complete/core";
import { getCurrentAdapter, type BetterAuthPlugin } from "better-auth";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "./db";
import { users } from "./db/schema";

/**
 * Handles: the unique @names players go by. Better Auth's username plugin stores them, checks them
 * and saves them in lower case (`users.username`), keeping the capitals as typed for display
 * (`users.display_username`). This file makes sure every account has one.
 */

/** Whether nobody has a handle yet, regardless of case. */
type IsFree = (handle: string) => Promise<boolean>;

/** A handle made from a name (see `handleFromName`), or "Player" when the name gives none. */
export function handleBase(name: string, length = HANDLE_MAX): string {
  return handleFromName(name, length) || "Player";
}

/**
 * A free handle made from a name: the name alone if it's free and nobody's reserved it, or with a
 * number added. A name that gives no handle of its own gets one like "Player_42".
 */
export async function freeHandle(
  name: string,
  isFree: IsFree,
  random: () => number = Math.random,
): Promise<string> {
  const whole = handleBase(name);
  if (handleProblem(whole) === null && (await isFree(whole))) return whole;
  for (const digits of [2, 2, 3, 3, 4, 4, 6, 6]) {
    const number = String(Math.floor(random() * 10 ** digits)).padStart(digits, "0");
    const handle = `${handleBase(name, HANDLE_MAX - digits - 1)}_${number}`;
    if (await isFree(handle)) return handle;
  }
  return `${handleBase(name, HANDLE_MAX - 7)}_${crypto.randomUUID().slice(0, 6)}`;
}

/**
 * Gives every account a handle as it's created: the one asked for when it's valid and free, and
 * otherwise one made from the display name. Guests have none.
 *
 * Better Auth runs plugins' hooks in order, so this one goes before the username plugin's. That
 * one would refuse a handle taken in the meantime, after the sign-in code had already been used.
 */
export function handles(): BetterAuthPlugin {
  return {
    id: "handles",
    init: (ctx) => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              before: async (user) => {
                const fields = user as { isAnonymous?: unknown; username?: unknown };
                if (fields.isAnonymous === true) return;
                const adapter = await getCurrentAdapter(ctx.adapter);
                const isFree: IsFree = async (handle) =>
                  !(await adapter.findOne({
                    model: "user",
                    where: [{ field: "username", value: handle.toLowerCase() }],
                  }));
                const asked = typeof fields.username === "string" ? fields.username : "";
                if (asked && handleProblem(asked) === null && (await isFree(asked))) return;
                const handle = await freeHandle(user.name || asked, isFree);
                return { data: { username: handle.toLowerCase(), displayUsername: handle } };
              },
            },
          },
        },
      },
    }),
  };
}

/** Gives a handle to an account from before handles, the first time it's used since. */
export async function ensureHandle(db: Database, user: { id: string; name: string }) {
  const isFree: IsFree = async (handle) => {
    const [taken] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, handle.toLowerCase()))
      .limit(1);
    return !taken;
  };
  const handle = await freeHandle(user.name, isFree);
  try {
    await db
      .update(users)
      .set({ username: handle.toLowerCase(), displayUsername: handle })
      .where(and(eq(users.id, user.id), isNull(users.username)));
  } catch (error) {
    // Another request took the same handle a moment earlier. The next request tries again.
    console.error("Couldn't give an account a handle:", error);
  }
}
