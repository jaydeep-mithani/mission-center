/**
 * Request schemas: the API checks what clients send with these. This file is its own entry,
 * `@mission-complete/core/schemas`, and only the API imports it. Clients get the matching types from
 * the main entry, so the browser never downloads Zod.
 */
import { z } from "zod";
import { SHELF_MAX_PAGES, type DiscoverShelfId } from "./contracts";
import { GAME_FORMATS, MISSION_STATUSES } from "./missions";

// Zod can compile faster object parsers at runtime, and tests whether that's allowed when the first
// object schema is built. Cloudflare Workers forbid it, and if the web app ever loaded these
// schemas, its Content-Security-Policy would block the test and log a security error on every page
// load. Switching it off before the first schema skips the test, and tests on Node then parse the
// same way as the live API. Parsing gives the same results either way.
z.config({ jitless: true });

export const catalogGameIdSchema = z
  .string()
  .regex(/^(?:igdb|sample):\d+$/, "That isn't a game from the catalog.");

export const catalogSearchSchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters.").max(80),
});

export const newMissionSchema = z.object({
  gameId: catalogGameIdSchema,
  platformId: z.number().int(),
  status: z.enum(MISSION_STATUSES).default("backlog"),
  progress: z.number().int().min(0).max(100).default(0),
  format: z.enum(GAME_FORMATS).nullable().default(null),
  favourite: z.boolean().default(false),
  /** Left out, it follows the catalog's guess. */
  endless: z.boolean().optional(),
});
export type NewMissionInput = z.input<typeof newMissionSchema>;
export type NewMission = z.output<typeof newMissionSchema>;

export const debriefSchema = z
  .object({
    status: z.enum(MISSION_STATUSES).optional(),
    progress: z.number().int().min(0).max(100).optional(),
    hoursPlayed: z.number().min(0).max(100_000).nullable().optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    favourite: z.boolean().optional(),
    format: z.enum(GAME_FORMATS).nullable().optional(),
    endless: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((debrief) => Object.values(debrief).some((value) => value !== undefined), {
    message: "There's nothing to report.",
  });
export type DebriefInput = z.input<typeof debriefSchema>;
export type Debrief = z.output<typeof debriefSchema>;

export const shelfParamsSchema = z.object({
  shelf: z.enum(["popular", "new", "upcoming", "classics"] satisfies DiscoverShelfId[]),
});

export const shelfPageSchema = z.object({
  page: z.coerce
    .number()
    .int()
    .min(0)
    .max(SHELF_MAX_PAGES - 1)
    .default(0),
});
