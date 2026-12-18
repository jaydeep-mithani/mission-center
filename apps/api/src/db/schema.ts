import {
  GAME_FORMATS,
  MISSION_STATUSES,
  PLATFORM_FAMILIES,
  RELEASE_PRECISIONS,
  XP_EVENT_KINDS,
  type CatalogPlatform,
  type CatalogSource,
  type GameMode,
} from "@mission-complete/core";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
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
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// Sign-in tables, written and read by Better Auth (src/auth.ts). Their fields are Better Auth's core
// schema plus the anonymous plugin's `isAnonymous` and the username plugin's handles; the names are
// plural like the rest (`usePlural`).

/** Everyone who uses the app: guests and signed-in players alike. */
export const users = pgTable("users", {
  id: text().primaryKey(),
  /**
   * The display name: from the sign-in provider or chosen by the player, and "Guest" for guests.
   * Empty for an email account until its owner picks one.
   */
  name: text().notNull(),
  /** Guests get a made-up address on a reserved domain, so this is never empty. */
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  /** A guest: no sign-in method yet. */
  isAnonymous: boolean().notNull().default(false),
  /** The @handle in lower case, so it's unique regardless of case. Guests have none. */
  username: text().unique(),
  /** The handle as its owner typed it, capitals and all. */
  displayUsername: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    /** The value in the session cookie. */
    token: text().notNull().unique(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

/** The sign-in methods linked to a user, such as their Google or Twitch account. */
export const accounts = pgTable(
  "accounts",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The provider's own id for the user. */
    accountId: text().notNull(),
    providerId: text().notNull(),
    // The provider's tokens, encrypted (`encryptOAuthTokens`). Nothing calls the providers with
    // them yet.
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    /** Unused: email sign-in works with codes sent by email, not passwords. */
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("accounts_provider_account_idx").on(table.providerId, table.accountId),
    index("accounts_user_idx").on(table.userId),
  ],
);

/** Short-lived values, such as the state of a sign-in that's waiting for its provider. */
export const verifications = pgTable(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/** Sign-in attempts per address, so every Worker instance sees the same count. */
export const rateLimits = pgTable("rate_limits", {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  /** Milliseconds since 1970. */
  lastRequest: bigint({ mode: "number" }).notNull(),
});

export const players = pgTable("players", {
  /** The player's user, so deleting a user deletes everything they've logged. */
  id: text()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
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
  /** Hours to finish at a normal pace, for the long-haul bonus. */
  timeToBeatHours: real(),
  /** Hours for the main story alone, and for 100%. They set a finished game's least progress. */
  mainStoryHours: real(),
  completionistHours: real(),
  /** The first release and how exact it is. Games that aren't out can't be started. */
  releaseDate: date({ mode: "string" }),
  releasePrecision: text({ enum: RELEASE_PRECISIONS }),
  modes: jsonb().$type<GameMode[]>().notNull().default([]),
  /** The catalog's guess that the game never ends. New missions start from it. */
  endless: boolean().notNull().default(false),
  /** The game plays only online and its servers have shut down, so it can't be played any more. */
  shutDown: boolean().notNull().default(false),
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
    /**
     * Tracked as an endless game: hours and ribbons instead of progress and a finish. Null
     * follows the catalog's guess (games.endless), so the mission picks up better data later.
     */
    endless: boolean(),
    progress: smallint().notNull().default(0),
    /** The highest progress ever reported. Progress XP is only paid above it. */
    maxProgress: smallint().notNull().default(0),
    hoursPlayed: real(),
    /** The most hours ever logged. Ribbons are only paid above it. */
    maxHoursPlayed: real().notNull().default(0),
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
    /** Empty for rewards that aren't about one mission, such as achievements. */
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

export const playerAchievements = pgTable(
  "player_achievements",
  {
    playerId: text()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    achievementId: text().notNull(),
    unlockedAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.playerId, table.achievementId] })],
);
