import type { GameIntelDto } from "./contracts";
import { formatRelease, isReleased, type ReleaseInfo } from "./games";

/** A short fact about a game, for the intel panels and HQ's daily intel drop. */
export interface Tidbit {
  /** Stable, so a day's pick stays put and lists have keys. */
  id: string;
  text: string;
}

const numbers = new Intl.NumberFormat("en");
const plural = (count: number, word: string) =>
  `${numbers.format(count)} ${word}${count === 1 ? "" : "s"}`;

/** Engine names IGDB uses for engines without a public name. */
const UNNAMED_ENGINES = new Set(["In-house engine", "Proprietary engine"]);

/** The Game Awards first, since winning one is the best story. */
function awardTidbit({ awards }: GameIntelDto): string | null {
  const won = awards.filter((award) => award.won);
  const goty = won.some((award) => award.award === "Game of the Year");
  if (goty) {
    return won.length > 1
      ? `Won Game of the Year at The Game Awards, and ${plural(won.length - 1, "more award")}.`
      : "Won Game of the Year at The Game Awards.";
  }
  const [first] = won;
  if (first) {
    return won.length > 1
      ? `Won ${won.length} awards at The Game Awards, including ${first.award}.`
      : `Won ${first.award} at The Game Awards.`;
  }
  const [nominated] = awards;
  if (!nominated) return null;
  return awards.length > 1
    ? `Nominated for ${awards.length} awards at The Game Awards.`
    : `Nominated for ${nominated.award} at The Game Awards.`;
}

function makersTidbit({ developers, publishers }: GameIntelDto): string | null {
  const [developer] = developers;
  if (!developer) return null;
  const others = publishers.filter((publisher) => !developers.includes(publisher));
  const [publisher] = others;
  if (publisher) return `Made by ${developer}, published by ${publisher}.`;
  return publishers.includes(developer)
    ? `Made and published by ${developer}.`
    : `Made by ${developer}.`;
}

/** How old a game is, for games out for a year or more with a known day of release. */
function releaseAge(release: ReleaseInfo, now: Date) {
  if (!isReleased(release, now) || !release.releaseDate || release.releasePrecision !== "day") {
    return null;
  }
  const released = new Date(`${release.releaseDate}T00:00:00Z`);
  const year = released.getUTCFullYear();
  const years = now.getUTCFullYear() - year;
  if (years < 1) return null;
  // Its birthday this year, to the day.
  const birthday = Date.UTC(now.getUTCFullYear(), released.getUTCMonth(), released.getUTCDate());
  const daysAway = Math.round((birthday - now.getTime()) / 86_400_000);
  if (daysAway >= -3 && daysAway <= 7) return { years, year, birthday: true };
  return { years: daysAway > 0 ? years - 1 : years, year, birthday: false };
}

/** What's timely about the release: a countdown for a game that isn't out, or a birthday. */
function releaseTidbit(release: ReleaseInfo, intel: GameIntelDto, now: Date): string | null {
  if (!isReleased(release, now)) {
    const when = formatRelease(release);
    const following =
      intel.followers >= 10 ? ` ${plural(intel.followers, "player")} are following it.` : "";
    return when === "TBA" || !when
      ? `Announced, with no release date yet.${following}`
      : `Coming ${when}.${following}`;
  }
  const age = releaseAge(release, now);
  return age?.birthday ? `Turns ${age.years} this week. Happy birthday!` : null;
}

/** A plain age is less of a story, so it comes late, and only for games 5 years or older. */
function ageTidbit(release: ReleaseInfo, now: Date): string | null {
  const age = releaseAge(release, now);
  if (!age || age.birthday || age.years < 5) return null;
  return `Came out ${age.years} years ago, in ${age.year}.`;
}

/**
 * Short facts about a game from its catalog intel, the surprising ones first: awards, the name
 * it had before release, whether you can pet the dog. Facts the catalog doesn't have are skipped,
 * so a game can have none.
 */
export function gameTidbits(release: ReleaseInfo, intel: GameIntelDto, now: Date): Tidbit[] {
  const engine = intel.engines.find((name) => !UNNAMED_ENGINES.has(name));
  const [workingTitle] = intel.workingTitles;
  const [nickname] = intel.nicknames;
  const candidates: [string, string | null][] = [
    ["awards", awardTidbit(intel)],
    ["working-title", workingTitle ? `Its working title was ${workingTitle}.` : null],
    ["pet-the-dog", intel.petTheDog ? "You can pet the dog." : null],
    ["release", releaseTidbit(release, intel, now)],
    ["nickname", nickname ? `Players call it ${nickname}.` : null],
    ["crowdfunded", intel.crowdfunded ? "Players crowdfunded it." : null],
    [
      "critics",
      intel.criticScore !== null && intel.criticReviews >= 3
        ? `Critics scored it ${intel.criticScore}/100.`
        : null,
    ],
    [
      "players",
      intel.playerScore !== null && intel.playerRatings >= 50
        ? `Players rate it ${intel.playerScore}/100, from ${plural(intel.playerRatings, "rating")}.`
        : null,
    ],
    [
      "series",
      intel.series && intel.series.games > 1
        ? `Part of ${intel.series.name}: ${plural(intel.series.games, "game")} so far.`
        : null,
    ],
    ["age", ageTidbit(release, now)],
    ["makers", makersTidbit(intel)],
    ["engine", engine ? `Built on ${engine}.` : null],
    [
      "max-players",
      intel.maxPlayers && intel.maxPlayers >= 8
        ? `Up to ${numbers.format(intel.maxPlayers)} players in one match.`
        : null,
    ],
    ["languages", intel.languages >= 10 ? `Playable in ${intel.languages} languages.` : null],
  ];
  return candidates.flatMap(([id, text]) => (text ? [{ id, text }] : []));
}

/** A number from a string, the same every time, to pick something "of the day". */
export function stableHash(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}
