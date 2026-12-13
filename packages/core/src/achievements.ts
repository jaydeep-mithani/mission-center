import type { Genre } from "./genres";

/** What the achievement rules look at. The API works these out from a player's missions and history. */
export interface PlayerStats {
  /** Every tracked game, wishlist included. */
  missions: number;
  owned: number;
  /** Games on the wishlist. */
  targets: number;
  /** Owned games that have been started. */
  started: number;
  /** Finished games, platinum ones included. */
  accomplished: number;
  /** Games taken to platinum (100%) while being tracked. */
  platinum: number;
  coldCases: number;
  /** The longest finished game, by its usual time to beat, in hours. */
  longestFinishHours: number;
  /** Hours played across every game, as logged in debriefs. */
  hoursPlayed: number;
  /** Owned endless games: online shooters, MMOs and other games with no ending. */
  endlessGames: number;
  /** Endless games that have been started. */
  endlessStarted: number;
  /** The most hours logged in one endless game. */
  endlessHours: number;
  /** Genres of finished games. */
  finishedGenres: Genre[];
  /** How many genres finished games cover, each game counting for one genre. */
  genresCovered: number;
  /** Genres of the games being played now. */
  activeGenres: Genre[];
  /** Kinds of platform owned on: PC, PlayStation, Xbox, Nintendo, mobile and other. */
  platformFamilies: number;
  favourites: number;
  /** Games with a rating. */
  rated: number;
  targetsAcquired: number;
  retreats: number;
  debriefs: number;
  /** Debriefs filed on a Saturday and the Sunday right after it. */
  weekendOps: boolean;
  /** The most days in a row with a debrief. */
  longestStreak: number;
}

export const EMPTY_STATS: PlayerStats = {
  missions: 0,
  owned: 0,
  targets: 0,
  started: 0,
  accomplished: 0,
  platinum: 0,
  coldCases: 0,
  longestFinishHours: 0,
  hoursPlayed: 0,
  endlessGames: 0,
  endlessStarted: 0,
  endlessHours: 0,
  finishedGenres: [],
  genresCovered: 0,
  activeGenres: [],
  platformFamilies: 0,
  favourites: 0,
  rated: 0,
  targetsAcquired: 0,
  retreats: 0,
  debriefs: 0,
  weekendOps: false,
  longestStreak: 0,
};

/** Achievement categories, in the order the app lists them. */
export const ACHIEVEMENT_CATEGORIES = [
  { id: "collection", name: "Collection", description: "Build your library." },
  { id: "campaigns", name: "Campaigns", description: "Start games and see them through." },
  { id: "playtime", name: "Playtime", description: "Put in the hours." },
  { id: "endless", name: "Endless", description: "Log hours in games that never end." },
  { id: "genres", name: "Genres", description: "Finish games across genres." },
  { id: "debriefs", name: "Debriefs", description: "Keep your log up to date." },
  { id: "hall-of-fame", name: "Hall of Fame", description: "Rate games and star favourites." },
  { id: "platinum", name: "Platinum", description: "Take games to 100%." },
  { id: "platforms", name: "Platforms", description: "Play across platforms." },
] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number]["id"];

export const ACHIEVEMENT_TIERS = ["bronze", "silver", "gold"] as const;
export type AchievementTier = (typeof ACHIEVEMENT_TIERS)[number];

/**
 * How hard an achievement is, from 1 (a minute in the app) to 5 (years of play). Difficulty
 * orders the list, and sets the tier and the XP, so the balance lives in one place.
 */
export const DIFFICULTIES = {
  1: { tier: "bronze", xp: 25 },
  2: { tier: "bronze", xp: 50 },
  3: { tier: "silver", xp: 100 },
  4: { tier: "gold", xp: 150 },
  5: { tier: "gold", xp: 300 },
} as const satisfies Record<number, { tier: AchievementTier; xp: number }>;
export type Difficulty = keyof typeof DIFFICULTIES;

interface AchievementRule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: AchievementCategory;
  readonly difficulty: Difficulty;
  /** How many of the measured thing it takes. */
  readonly target: number;
  readonly measure: (stats: PlayerStats) => number;
  /** For genre achievements, the genres that count. */
  readonly genres?: readonly Genre[];
  /** Set to false for achievements that aren't worth aiming for, like shelving a game. */
  readonly suggested?: false;
  /** Suggests it only to players this applies to, such as those who play endless games. */
  readonly suggestedWhen?: (stats: PlayerStats) => boolean;
}

export interface Achievement extends AchievementRule {
  readonly tier: AchievementTier;
  readonly xp: number;
}

type CountStat = {
  [K in keyof PlayerStats]: PlayerStats[K] extends number ? K : never;
}[keyof PlayerStats];

const count = (stat: CountStat) => (stats: PlayerStats) => stats[stat];
const flag = (test: (stats: PlayerStats) => boolean) => (stats: PlayerStats) =>
  test(stats) ? 1 : 0;

/** Finish one game of any of these genres. */
const finishGenre = (genres: readonly Genre[]) => ({
  genres,
  target: 1,
  measure: flag((stats) => stats.finishedGenres.some((genre) => genres.includes(genre))),
});

/** Finish a game whose usual time to beat is at least this many hours. */
const finishLongGame = (hours: number) => ({
  target: 1,
  measure: flag((stats) => stats.longestFinishHours >= hours),
});

const playsEndless = (stats: PlayerStats) => stats.endlessGames > 0;

function inCategory(
  category: AchievementCategory,
  rules: readonly Omit<AchievementRule, "category">[],
): AchievementRule[] {
  return rules.map((rule) => ({ ...rule, category }));
}

// Each category runs from easiest to hardest.
const RULES: readonly AchievementRule[] = [
  // prettier-ignore
  ...inCategory("collection", [
    { id: "first-contact", name: "First Contact", description: "Add your first game.", difficulty: 1, target: 1, measure: count("missions") },
    { id: "on-the-radar", name: "On the Radar", description: "Mark a game you want as a target.", difficulty: 1, target: 1, measure: count("targets") },
    { id: "target-acquired", name: "Target Acquired", description: "Get a game from your targets.", difficulty: 2, target: 1, measure: count("targetsAcquired") },
    { id: "quartermaster", name: "Quartermaster", description: "Own 10 games.", difficulty: 2, target: 10, measure: count("owned") },
    { id: "armory", name: "Armory", description: "Own 25 games.", difficulty: 3, target: 25, measure: count("owned") },
    { id: "arsenal", name: "Arsenal", description: "Own 50 games.", difficulty: 4, target: 50, measure: count("owned") },
    { id: "stockpile", name: "Stockpile", description: "Own 100 games.", difficulty: 5, target: 100, measure: count("owned") },
  ]),
  // prettier-ignore
  ...inCategory("campaigns", [
    { id: "boots-on-the-ground", name: "Boots on the Ground", description: "Start playing a game.", difficulty: 1, target: 1, measure: count("started") },
    { id: "tactical-retreat", name: "Tactical Retreat", description: "Shelve a game. Knowing when to stop counts too.", difficulty: 1, target: 1, measure: count("retreats"), suggested: false },
    { id: "mission-accomplished", name: "Mission Accomplished", description: "Finish a game.", difficulty: 2, target: 1, measure: count("accomplished") },
    { id: "veteran", name: "Veteran", description: "Finish 5 games.", difficulty: 3, target: 5, measure: count("accomplished") },
    { id: "cold-case", name: "Cold Case", description: "Finish a game that waited a year or more in your collection.", difficulty: 3, target: 1, measure: count("coldCases") },
    { id: "ace", name: "Ace", description: "Finish 10 games.", difficulty: 4, target: 10, measure: count("accomplished") },
    { id: "war-hero", name: "War Hero", description: "Finish 25 games.", difficulty: 5, target: 25, measure: count("accomplished") },
    { id: "iron-will", name: "Iron Will", description: "Finish 50 games.", difficulty: 5, target: 50, measure: count("accomplished") },
  ]),
  // prettier-ignore
  ...inCategory("playtime", [
    { id: "warm-up", name: "Warm-Up", description: "Log 10 hours of play.", difficulty: 2, target: 10, measure: count("hoursPlayed") },
    { id: "tour-of-duty", name: "Tour of Duty", description: "Log 50 hours of play.", difficulty: 3, target: 50, measure: count("hoursPlayed") },
    { id: "marathon", name: "Marathon", description: "Finish a game that takes 40 hours or more.", difficulty: 3, ...finishLongGame(40) },
    { id: "centurion", name: "Centurion", description: "Log 100 hours of play.", difficulty: 3, target: 100, measure: count("hoursPlayed") },
    { id: "epic", name: "Epic", description: "Finish a game that takes 80 hours or more.", difficulty: 4, ...finishLongGame(80) },
    { id: "long-service", name: "Long Service", description: "Log 250 hours of play.", difficulty: 4, target: 250, measure: count("hoursPlayed") },
    { id: "lifer", name: "Lifer", description: "Log 500 hours of play.", difficulty: 5, target: 500, measure: count("hoursPlayed") },
  ]),
  // Only suggested to players with an endless game: plenty of players never play one.
  // prettier-ignore
  ...inCategory("endless", [
    { id: "drop-zone", name: "Drop Zone", description: "Start an endless game, like an online shooter or an MMO.", difficulty: 1, target: 1, measure: count("endlessStarted"), suggestedWhen: playsEndless },
    { id: "regular", name: "Regular", description: "Log 25 hours in one endless game.", difficulty: 2, target: 25, measure: count("endlessHours"), suggestedWhen: playsEndless },
    { id: "main-game", name: "Main Game", description: "Log 100 hours in one endless game.", difficulty: 3, target: 100, measure: count("endlessHours"), suggestedWhen: playsEndless },
    { id: "hardened", name: "Hardened", description: "Log 500 hours in one endless game.", difficulty: 4, target: 500, measure: count("endlessHours"), suggestedWhen: playsEndless },
    { id: "old-guard", name: "Old Guard", description: "Log 1,000 hours in one endless game.", difficulty: 5, target: 1000, measure: count("endlessHours"), suggestedWhen: playsEndless },
  ]),
  // prettier-ignore
  ...inCategory("genres", [
    { id: "leap-of-faith", name: "Leap of Faith", description: "Finish a platformer.", difficulty: 2, ...finishGenre(["platformer"]) },
    { id: "codebreaker", name: "Codebreaker", description: "Finish a puzzle game.", difficulty: 2, ...finishGenre(["puzzle"]) },
    { id: "marksman", name: "Marksman", description: "Finish a shooter.", difficulty: 2, ...finishGenre(["shooter"]) },
    { id: "close-quarters", name: "Close Quarters", description: "Finish a fighting or hack-and-slash game.", difficulty: 2, ...finishGenre(["fighting", "hack-and-slash"]) },
    { id: "full-throttle", name: "Full Throttle", description: "Finish a racing or sports game.", difficulty: 2, ...finishGenre(["racing", "sports"]) },
    { id: "indie-spirit", name: "Indie Spirit", description: "Finish an indie game.", difficulty: 2, ...finishGenre(["indie"]) },
    { id: "war-room", name: "War Room", description: "Finish a strategy or tactics game.", difficulty: 2, ...finishGenre(["strategy"]) },
    { id: "party-leader", name: "Party Leader", description: "Finish a role-playing game.", difficulty: 2, ...finishGenre(["rpg"]) },
    { id: "versatile", name: "Versatile", description: "Finish games in 3 different genres.", difficulty: 3, target: 3, measure: count("genresCovered") },
    { id: "all-rounder", name: "All-Rounder", description: "Finish games in 5 different genres.", difficulty: 4, target: 5, measure: count("genresCovered") },
    { id: "special-forces", name: "Special Forces", description: "Finish games in 8 different genres.", difficulty: 5, target: 8, measure: count("genresCovered") },
  ]),
  // prettier-ignore
  ...inCategory("debriefs", [
    { id: "first-report", name: "First Report", description: "File your first debrief.", difficulty: 1, target: 1, measure: count("debriefs") },
    { id: "on-a-roll", name: "On a Roll", description: "File debriefs 3 days in a row.", difficulty: 2, target: 3, measure: count("longestStreak") },
    { id: "weekend-ops", name: "Weekend Ops", description: "File debriefs on a Saturday and the Sunday after it.", difficulty: 2, target: 1, measure: flag((stats) => stats.weekendOps) },
    { id: "field-reporter", name: "Field Reporter", description: "File 25 debriefs.", difficulty: 3, target: 25, measure: count("debriefs") },
    { id: "week-long-op", name: "Week-Long Op", description: "File debriefs 7 days in a row.", difficulty: 3, target: 7, measure: count("longestStreak") },
    { id: "intel-officer", name: "Intel Officer", description: "File 100 debriefs.", difficulty: 4, target: 100, measure: count("debriefs") },
    { id: "unbroken", name: "Unbroken", description: "File debriefs 30 days in a row.", difficulty: 5, target: 30, measure: count("longestStreak") },
  ]),
  // prettier-ignore
  ...inCategory("hall-of-fame", [
    { id: "first-star", name: "First Star", description: "Add a game to your Hall of Fame.", difficulty: 1, target: 1, measure: count("favourites") },
    { id: "critic", name: "Critic", description: "Rate 10 games.", difficulty: 2, target: 10, measure: count("rated") },
    { id: "hall-of-fame", name: "Hall of Fame", description: "Add 5 games to your Hall of Fame.", difficulty: 2, target: 5, measure: count("favourites") },
    { id: "curator", name: "Curator", description: "Rate 25 games.", difficulty: 3, target: 25, measure: count("rated") },
    { id: "pantheon", name: "Pantheon", description: "Add 15 games to your Hall of Fame.", difficulty: 3, target: 15, measure: count("favourites") },
  ]),
  // prettier-ignore
  ...inCategory("platinum", [
    { id: "perfectionist", name: "Perfectionist", description: "Platinum a game: take it to 100%.", difficulty: 4, target: 1, measure: count("platinum") },
    { id: "completionist", name: "Completionist", description: "Platinum 5 games.", difficulty: 5, target: 5, measure: count("platinum") },
    { id: "flawless-record", name: "Flawless Record", description: "Platinum 10 games.", difficulty: 5, target: 10, measure: count("platinum") },
  ]),
  // prettier-ignore
  ...inCategory("platforms", [
    { id: "second-front", name: "Second Front", description: "Own games on 2 kinds of platform, like PC and a console.", difficulty: 3, target: 2, measure: count("platformFamilies") },
    { id: "platform-hopper", name: "Platform Hopper", description: "Own games on 3 kinds of platform.", difficulty: 4, target: 3, measure: count("platformFamilies") },
    { id: "all-terrain", name: "All Terrain", description: "Own games on 5 kinds of platform.", difficulty: 5, target: 5, measure: count("platformFamilies") },
  ]),
];

export const ACHIEVEMENTS: readonly Achievement[] = RULES.map((rule) => ({
  ...rule,
  ...DIFFICULTIES[rule.difficulty],
}));

const ACHIEVEMENTS_BY_ID = new Map(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]),
);

export function achievementById(id: string): Achievement | undefined {
  return ACHIEVEMENTS_BY_ID.get(id);
}

export function achievementProgress(
  achievement: Achievement,
  stats: PlayerStats,
): { current: number; target: number } {
  const current = Math.floor(achievement.measure(stats));
  return { current: Math.min(current, achievement.target), target: achievement.target };
}

export function isAchievementEarned(achievement: Achievement, stats: PlayerStats): boolean {
  return achievement.measure(stats) >= achievement.target;
}

/** Achievements the stats qualify for that the player hasn't been awarded yet. */
export function newlyEarnedAchievements(
  stats: PlayerStats,
  unlocked: ReadonlySet<string>,
): Achievement[] {
  return ACHIEVEMENTS.filter(
    (achievement) => !unlocked.has(achievement.id) && isAchievementEarned(achievement, stats),
  );
}

/** An achievement to aim for, and how far along the player is. */
export interface NextAchievement {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  xp: number;
  current: number;
  target: number;
}

interface Candidate {
  achievement: Achievement;
  current: number;
  target: number;
  /** For genre achievements: a game of that genre is being played. */
  inPlay: boolean;
  order: number;
}

const share = ({ current, target }: Candidate) => current / target;

/**
 * What to aim for next, so the app can always answer "what's next?" right after a reward. Each
 * category puts forward its most reachable unearned achievement: one for a genre being played
 * first, then the one with the most progress, then the easiest. The easiest of those come first,
 * so a big ask like owning games on three kinds of platform waits until the quick wins are done,
 * and no two come from the same category.
 */
export function nextAchievements(
  stats: PlayerStats,
  unlocked: ReadonlySet<string>,
  limit = 3,
): NextAchievement[] {
  const picks: (Candidate & { categoryOrder: number })[] = [];
  ACHIEVEMENT_CATEGORIES.forEach((category, categoryOrder) => {
    const [best] = ACHIEVEMENTS.filter(
      (achievement) =>
        achievement.category === category.id &&
        achievement.suggested !== false &&
        (achievement.suggestedWhen?.(stats) ?? true) &&
        !unlocked.has(achievement.id),
    )
      .map((achievement, order) => ({
        achievement,
        order,
        inPlay: achievement.genres?.some((genre) => stats.activeGenres.includes(genre)) ?? false,
        ...achievementProgress(achievement, stats),
      }))
      .filter((candidate) => candidate.current < candidate.target)
      .sort(
        (a, b) =>
          Number(b.inPlay) - Number(a.inPlay) ||
          share(b) - share(a) ||
          a.achievement.difficulty - b.achievement.difficulty ||
          a.order - b.order,
      );
    if (best) picks.push({ ...best, categoryOrder });
  });

  return picks
    .sort(
      (a, b) =>
        a.achievement.difficulty - b.achievement.difficulty ||
        share(b) - share(a) ||
        a.categoryOrder - b.categoryOrder,
    )
    .slice(0, limit)
    .map(({ achievement, current, target }) => ({
      id: achievement.id,
      name: achievement.name,
      description: achievement.description,
      category: achievement.category,
      tier: achievement.tier,
      xp: achievement.xp,
      current,
      target,
    }));
}
