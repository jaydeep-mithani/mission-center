import {
  GAME_FORMATS,
  MISSION_STATUSES,
  PLATFORM_FAMILIES,
  XP_EVENT_KINDS,
  type CatalogPlatform,
  type CatalogSource,
} from "@mission-complete/core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Column names are written in camelCase here and stored in snake_case (`casing: "snake_case"`).

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const players = pgTable("players", {
  /** The id from whichever sign-in method created the player. */
  id: text().primaryKey(),
  callsign: text().notNull(),
  /** Running total of the XP ledger, kept here so reads stay cheap. */
  xp: integer().notNull().default(0),
  createdAt: createdAt(),
});

/** A local copy of the catalog entries players have added, so missions don't depend on the catalog being up. */
export const games = pgTable("games", {
  /** Source and the source's own id, such as "igdb:1942". */
  id: text().primaryKey(),
  source: text().$type<CatalogSource>().notNull(),
  name: text().notNull(),
  slug: text().notNull(),
  coverUrl: text(),
  releaseYear: integer(),
  platforms: jsonb().$type<CatalogPlatform[]>().notNull(),
  genres: jsonb().$type<string[]>().notNull(),
  timeToBeatHours: real(),
  syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const missions = pgTable(
  "missions",
  {
    id: uuid().primaryKey().defaultRandom(),
    playerId: text()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    gameId: text()
      .notNull()
      .references(() => games.id),
    platformId: integer().notNull(),
    platformName: text().notNull(),
    platformFamily: text({ enum: PLATFORM_FAMILIES }).notNull(),
    format: text({ enum: GAME_FORMATS }),
    status: text({ enum: MISSION_STATUSES }).notNull(),
    progress: smallint().notNull().default(0),
    /** The highest progress ever reported. Progress XP is only paid above it. */
    maxProgress: smallint().notNull().default(0),
    hoursPlayed: real(),
    rating: smallint(),
    favourite: boolean().notNull().default(false),
    acquiredAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    accomplishedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("missions_player_game_platform_idx").on(
      table.playerId,
      table.gameId,
      table.platformId,
    ),
    index("missions_player_updated_idx").on(table.playerId, table.updatedAt),
    check("missions_progress_range", sql`${table.progress} between 0 and 100`),
    check("missions_max_progress_range", sql`${table.maxProgress} between 0 and 100`),
    check("missions_rating_range", sql`${table.rating} is null or ${table.rating} between 1 and 5`),
  ],
);

/** Every report a player files about a mission. */
export const debriefs = pgTable(
  "debriefs",
  {
    id: uuid().primaryKey().defaultRandom(),
    missionId: uuid()
      .notNull()
      .references(() => missions.id, { onDelete: "cascade" }),
    playerId: text()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    statusBefore: text({ enum: MISSION_STATUSES }).notNull(),
    statusAfter: text({ enum: MISSION_STATUSES }).notNull(),
    progressBefore: smallint().notNull(),
    progressAfter: smallint().notNull(),
    note: text(),
    xpAwarded: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    index("debriefs_player_created_idx").on(table.playerId, table.createdAt),
    index("debriefs_mission_idx").on(table.missionId),
  ],
);

/**
 * The XP ledger. A player's XP is the sum of their events, and a mission's events record which
 * one-time milestones it has already paid.
 */
export const xpEvents = pgTable(
  "xp_events",
  {
    // A sequence rather than a UUID, so events written in one request keep their order.
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    playerId: text()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** Empty for rewards that aren't about one mission, such as medals. */
    missionId: uuid().references(() => missions.id, { onDelete: "cascade" }),
    kind: text({ enum: XP_EVENT_KINDS }).notNull(),
    amount: integer().notNull(),
    label: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("xp_events_player_id_idx").on(table.playerId, table.id),
    index("xp_events_mission_idx").on(table.missionId),
  ],
);

export const playerMedals = pgTable(
  "player_medals",
  {
    playerId: text()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    medalId: text().notNull(),
    unlockedAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.playerId, table.medalId] })],
);
