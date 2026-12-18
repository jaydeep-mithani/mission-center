/**
 * The API contract shared by the API and its clients: the shapes of responses, and the types of what
 * clients send. The schemas that check requests are in schemas.ts, which only the API imports, so
 * clients don't load Zod.
 */
import type {
  AchievementCategory,
  AchievementTier,
  NextAchievement,
  PlayerStats,
} from "./achievements";
import type { GameMode, ReleasePrecision } from "./games";
import type { LevelInfo } from "./levels";
import type { GameFormat, MissionStatus } from "./missions";
import type { PlatformFamily } from "./platforms";
import type { XpAward, XpEventKind } from "./xp";

export const CATALOG_SOURCES = ["igdb", "sample"] as const;
export type CatalogSource = (typeof CATALOG_SOURCES)[number];

export interface CatalogPlatform {
  id: number;
  name: string;
  family: PlatformFamily;
}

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
  /** How long the main game usually takes, when the catalog knows. Pays the long-haul bonus. */
  timeToBeatHours: number | null;
  /** Hours for the main story alone, and for 100%. They set how far along a finished game is. */
  mainStoryHours: number | null;
  completionistHours: number | null;
  /** The first release, "YYYY-MM-DD", and how exact it is. A game that isn't out can't be started. */
  releaseDate: string | null;
  releasePrecision: ReleasePrecision | null;
  modes: GameMode[];
  /**
   * Whether the game plays on with no ending, like an online shooter or an MMO. A guess from its
   * modes and genres: players can change it for their own copy.
   */
  endless: boolean;
  /**
   * Whether the game can't be played any more, because it plays only online and its servers have
   * shut down. Players can still track it, for the time they put in.
   */
  shutDown: boolean;
}

/** What clients send to add a mission or debrief one. Their schemas are in schemas.ts. */
export type { Debrief, DebriefInput, NewMission, NewMissionInput } from "./schemas";

export interface MissionDto {
  id: string;
  game: Pick<
    CatalogGame,
    | "id"
    | "name"
    | "coverUrl"
    | "releaseYear"
    | "timeToBeatHours"
    | "mainStoryHours"
    | "completionistHours"
    | "genres"
    | "source"
    | "releaseDate"
    | "releasePrecision"
    | "shutDown"
  >;
  platform: CatalogPlatform;
  format: GameFormat | null;
  status: MissionStatus;
  /** Whether this copy is tracked as an endless game: hours and ribbons, no progress or finish. */
  endless: boolean;
  progress: number;
  maxProgress: number;
  hoursPlayed: number | null;
  /** The most hours ever logged. Ribbons are only paid above it. */
  maxHoursPlayed: number;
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

export interface AchievementDto {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  xp: number;
}

export interface RewardsDto {
  awards: XpAward[];
  achievements: AchievementDto[];
  xpGained: number;
  before: LevelInfo;
  after: LevelInfo;
  /** What to aim for next, after these rewards. */
  next: NextAchievement[];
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

/** One week of play, Monday to Sunday in the player's time zone. */
export interface ActivityWeekDto {
  /** The Monday the week starts on, "YYYY-MM-DD". */
  week: string;
  xp: number;
  debriefs: number;
}

export interface ProfileDto {
  callsign: string;
  level: LevelInfo;
  stats: PlayerStats;
  achievements: { id: string; unlockedAt: string }[];
  next: NextAchievement[];
  recentXp: XpLogEntryDto[];
  /** The last 12 weeks, oldest first. */
  activity: ActivityWeekDto[];
}

/** Ways to sign in. Anyone can also continue as a guest and sign in later. */
export const SIGN_IN_PROVIDERS = ["google", "discord", "twitch"] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export interface HealthDto {
  ok: true;
  catalog: CatalogSource;
  /** The sign-in providers this server has keys for, in display order. */
  signIn: SignInProvider[];
  /** Whether people can create an account, or sign in, with a code sent to their email. */
  email: boolean;
  /** The public key for the email form's bot check (Cloudflare Turnstile), when it has one. */
  turnstileSiteKey: string | null;
}

export interface CatalogSearchDto {
  source: CatalogSource;
  results: CatalogGame[];
}

/** The lists Acquire shows before a search, in order. */
export const DISCOVER_SHELVES = [
  { id: "popular", title: "Popular right now", hint: "What players are in the middle of" },
  { id: "new", title: "New arrivals", hint: "Out in the last two months" },
  { id: "upcoming", title: "Most anticipated", hint: "Coming soon: mark them as targets" },
  { id: "classics", title: "All-time greats", hint: "The best rated, ever" },
] as const;
export type DiscoverShelfId = (typeof DISCOVER_SHELVES)[number]["id"];

/** A game to suggest as a search, by name. */
export interface TrendingGameDto {
  id: string;
  name: string;
}

export interface DiscoverDto {
  source: CatalogSource;
  /** Shelves the catalog has games for. Empty ones are left out. */
  shelves: { id: DiscoverShelfId; games: CatalogGame[] }[];
  /** Games players are looking up right now, as search ideas. Empty when the catalog can't tell. */
  trending: TrendingGameDto[];
}

/** How many games a page of a list holds, and how many pages a list can have. */
export const SHELF_PAGE_SIZE = 24;
export const SHELF_MAX_PAGES = 10;

/** One page of a list from Acquire, for the list's own page. */
export interface ShelfPageDto {
  source: CatalogSource;
  shelf: DiscoverShelfId;
  games: CatalogGame[];
  /** Whether a next page has games. */
  hasMore: boolean;
}

/**
 * The trivia the catalog has about a game: who made it, what it won, what it was called before
 * release, and games like it. Every field can be empty.
 */
export interface GameIntelDto {
  id: string;
  summary: string | null;
  developers: string[];
  publishers: string[];
  engines: string[];
  /** The series it belongs to, and how many games the series has. */
  series: { name: string; games: number } | null;
  /** Out of 100, with how many reviews or ratings it's from. */
  criticScore: number | null;
  criticReviews: number;
  playerScore: number | null;
  playerRatings: number;
  /** Players following it before release. */
  followers: number;
  /** The Game Awards, won or nominated. */
  awards: { award: string; won: boolean }[];
  workingTitles: string[];
  /** Short names players use, like "BotW". */
  nicknames: string[];
  languages: number;
  perspectives: string[];
  themes: string[];
  /** The most players in one online match, when known. */
  maxPlayers: number | null;
  crowdfunded: boolean;
  /** Yes, really: whether you can pet the dog. */
  petTheDog: boolean;
  similar: { id: string; name: string; coverUrl: string | null }[];
  /** A wide piece of key art or a screenshot, for a backdrop. */
  heroUrl: string | null;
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
