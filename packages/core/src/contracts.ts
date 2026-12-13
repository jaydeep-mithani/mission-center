/**
 * The API contract shared by the API and its clients: request schemas (validated on the server,
 * reused for typing on the client) and response shapes.
 */
import { z } from "zod";
import type { LevelInfo } from "./levels";
import type { MedalTier, PlayerStats } from "./medals";
import { GAME_FORMATS, MISSION_STATUSES, type GameFormat, type MissionStatus } from "./missions";
import type { Objective } from "./objectives";
import { PLATFORM_FAMILIES } from "./platforms";
import type { XpAward, XpEventKind } from "./xp";

export const CATALOG_SOURCES = ["igdb", "sample"] as const;
export type CatalogSource = (typeof CATALOG_SOURCES)[number];

export const catalogPlatformSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  family: z.enum(PLATFORM_FAMILIES),
});
export type CatalogPlatform = z.infer<typeof catalogPlatformSchema>;

export interface CatalogGame {
  /** Source and the source's own id, such as "igdb:1942". */
  id: string;
  source: CatalogSource;
  name: string;
  slug: string;
  coverUrl: string | null;
  releaseYear: number | null;
  platforms: CatalogPlatform[];
  genres: string[];
  /** How long the main game usually takes, when the catalog knows. */
  timeToBeatHours: number | null;
}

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
    note: z.string().trim().max(500).optional(),
  })
  .refine((debrief) => Object.values(debrief).some((value) => value !== undefined), {
    message: "There's nothing to report.",
  });
export type DebriefInput = z.input<typeof debriefSchema>;
export type Debrief = z.output<typeof debriefSchema>;

export interface MissionDto {
  id: string;
  game: Pick<
    CatalogGame,
    "id" | "name" | "coverUrl" | "releaseYear" | "timeToBeatHours" | "genres" | "source"
  >;
  platform: CatalogPlatform;
  format: GameFormat | null;
  status: MissionStatus;
  progress: number;
  maxProgress: number;
  hoursPlayed: number | null;
  rating: number | null;
  favourite: boolean;
  /** Milestone rewards this mission has already paid. */
  claimed: XpEventKind[];
  acquiredAt: string | null;
  startedAt: string | null;
  accomplishedAt: string | null;
  /** When this mission last paid its daily debrief reward. */
  lastDebriefRewardAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MedalDto {
  id: string;
  name: string;
  description: string;
  tier: MedalTier;
  xp: number;
}

export interface RewardsDto {
  awards: XpAward[];
  medals: MedalDto[];
  xpGained: number;
  before: LevelInfo;
  after: LevelInfo;
  objectives: Objective[];
}

export interface MissionResultDto {
  mission: MissionDto;
  rewards: RewardsDto;
}

export interface XpLogEntryDto {
  id: string;
  kind: XpEventKind;
  amount: number;
  label: string;
  gameName: string | null;
  createdAt: string;
}

export interface ProfileDto {
  callsign: string;
  level: LevelInfo;
  stats: PlayerStats;
  medals: { id: string; unlockedAt: string }[];
  objectives: Objective[];
  recentXp: XpLogEntryDto[];
}

export interface HealthDto {
  ok: true;
  catalog: CatalogSource;
}

export interface CatalogSearchDto {
  source: CatalogSource;
  results: CatalogGame[];
}

export interface MissionListDto {
  missions: MissionDto[];
}

export interface DeletedMissionDto {
  level: LevelInfo;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    issues?: { path: string; message: string }[];
  };
}
