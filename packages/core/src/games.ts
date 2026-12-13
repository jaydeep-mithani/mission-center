/**
 * What the catalog says about how a game is played and when it comes out. Both change what a
 * player can do with it: a game that isn't out can't be started, and an endless one can't be
 * finished.
 */

/** Game modes, as IGDB lists them. */
export const GAME_MODES = [
  "single",
  "multiplayer",
  "coop",
  "split-screen",
  "mmo",
  "battle-royale",
] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const GAME_MODE_LABELS: Record<GameMode, string> = {
  single: "Single player",
  multiplayer: "Multiplayer",
  coop: "Co-op",
  "split-screen": "Split screen",
  mmo: "MMO",
  "battle-royale": "Battle royale",
};

/**
 * How exact a release date is. A date known only to the year is stored as the year's last day,
 * as IGDB does. "tba" means the game is announced without a date.
 */
export const RELEASE_PRECISIONS = ["day", "month", "quarter", "year", "tba"] as const;
export type ReleasePrecision = (typeof RELEASE_PRECISIONS)[number];

export interface ReleaseInfo {
  /** The first release anywhere, "YYYY-MM-DD". */
  releaseDate: string | null;
  releasePrecision: ReleasePrecision | null;
}

const dayStart = (date: string) => Date.parse(`${date}T00:00:00Z`);

/**
 * Whether a game is out. A game without a date counts as out unless it's announced as coming:
 * the catalog has plenty of old games with no date.
 */
export function isReleased({ releaseDate, releasePrecision }: ReleaseInfo, now: Date): boolean {
  if (releaseDate) return dayStart(releaseDate) <= now.getTime();
  return releasePrecision !== "tba";
}

const monthYear = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "Feb 23, 2027", "Feb 2027", "Q1 2027", "2028" or "TBA", as exact as the catalog knows. */
export function formatRelease({ releaseDate, releasePrecision }: ReleaseInfo): string | null {
  if (!releaseDate) return releasePrecision === "tba" ? "TBA" : null;
  const date = new Date(dayStart(releaseDate));
  switch (releasePrecision) {
    case "year":
      return String(date.getUTCFullYear());
    case "quarter":
      return `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
    case "month":
      return monthYear.format(date);
    default:
      return fullDate.format(date);
  }
}
