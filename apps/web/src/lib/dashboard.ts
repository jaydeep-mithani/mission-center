import {
  GENRE_LABELS,
  PLATFORM_FAMILY_LABELS,
  genresOf,
  isOwned,
  isReleased,
  type MissionDto,
  type MissionStatus,
} from "@mission-complete/core";

/** The numbers behind the Records dashboard, worked out from the player's missions. */

/** Statuses in the order a game moves through them. */
export const LIFECYCLE: readonly MissionStatus[] = [
  "wishlist",
  "backlog",
  "active",
  "shelved",
  "accomplished",
  "platinum",
];

export function collectionSplit(missions: readonly MissionDto[]) {
  return LIFECYCLE.map((status) => ({
    status,
    count: missions.filter((mission) => mission.status === status).length,
  }));
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const tenths = (hours: number) => Math.round(hours * 10) / 10;

export interface GameHours {
  id: string;
  name: string;
  /** Hours the player logged. */
  logged: number;
  /** Hours worked out from progress, for missions with none logged. */
  estimated: number;
  hours: number;
}

/**
 * A mission's hours: what the player logged, or an estimate when they logged none. The estimate
 * is the share of a 100% run their progress shows, or for a finished game without that, the
 * usual time to finish it. Missions with neither count for nothing rather than a guess.
 */
function missionHours(mission: MissionDto): { logged: number; estimated: number } {
  if (!isOwned(mission.status)) return { logged: 0, estimated: 0 };
  if (mission.hoursPlayed !== null && mission.hoursPlayed > 0) {
    return { logged: mission.hoursPlayed, estimated: 0 };
  }
  if (mission.endless) return { logged: 0, estimated: 0 };
  const { completionistHours, timeToBeatHours, mainStoryHours } = mission.game;
  if (completionistHours && mission.progress > 0) {
    return { logged: 0, estimated: (completionistHours * mission.progress) / 100 };
  }
  const finished = mission.accomplishedAt !== null;
  return { logged: 0, estimated: finished ? (timeToBeatHours ?? mainStoryHours ?? 0) : 0 };
}

/** Hours across every game, and each game's share, most played first. */
export function lifetimePlaytime(missions: readonly MissionDto[]) {
  // The same game on two platforms counts as one game.
  const byGame = new Map<string, GameHours>();
  for (const mission of missions) {
    const { logged, estimated } = missionHours(mission);
    if (logged + estimated === 0) continue;
    const game = byGame.get(mission.game.id) ?? {
      id: mission.game.id,
      name: mission.game.name,
      logged: 0,
      estimated: 0,
      hours: 0,
    };
    game.logged += logged;
    game.estimated += estimated;
    game.hours += logged + estimated;
    byGame.set(mission.game.id, game);
  }
  const games = [...byGame.values()]
    .map((game) => ({
      ...game,
      logged: tenths(game.logged),
      estimated: tenths(game.estimated),
      hours: tenths(game.hours),
    }))
    .sort((a, b) => b.hours - a.hours);
  return {
    logged: tenths(sum(games.map((game) => game.logged))),
    estimated: tenths(sum(games.map((game) => game.estimated))),
    total: tenths(sum(games.map((game) => game.hours))),
    games,
  };
}

/** Briefed games that are out and can be finished, and roughly how long finishing them takes. */
export function backlogToClear(missions: readonly MissionDto[], now: Date) {
  const waiting = missions.filter(
    (mission) => mission.status === "backlog" && !mission.endless && isReleased(mission.game, now),
  );
  const times = waiting.flatMap((mission) => {
    const hours = mission.game.timeToBeatHours ?? mission.game.mainStoryHours;
    return hours ? [hours] : [];
  });
  return {
    games: waiting.length,
    hours: Math.round(sum(times)),
    /** Games the catalog has no play time for, left out of the hours. */
    unknown: waiting.length - times.length,
  };
}

/**
 * Finished games out of the ones that can be finished: owned, out, and not endless. A game
 * finished once still counts after a replay sets it back to active.
 */
export function finishRate(missions: readonly MissionDto[], now: Date) {
  const finishable = missions.filter(
    (mission) =>
      isOwned(mission.status) &&
      !mission.endless &&
      (mission.accomplishedAt !== null || isReleased(mission.game, now)),
  );
  const finished = finishable.filter((mission) => mission.accomplishedAt !== null).length;
  return { finished, finishable: finishable.length };
}

export interface Count {
  key: string;
  label: string;
  count: number;
}

const ranked = (counts: Map<string, Count>) =>
  [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

/** Owned missions per platform family, most first. */
export function platformSplit(missions: readonly MissionDto[]): Count[] {
  const counts = new Map<string, Count>();
  for (const mission of missions) {
    if (!isOwned(mission.status)) continue;
    const { family } = mission.platform;
    const entry = counts.get(family) ?? {
      key: family,
      label: PLATFORM_FAMILY_LABELS[family],
      count: 0,
    };
    entry.count += 1;
    counts.set(family, entry);
  }
  return ranked(counts);
}

/** Owned games per genre, most first. A game in two genres counts in both. */
export function genreSplit(missions: readonly MissionDto[]): Count[] {
  const counts = new Map<string, Count>();
  const seen = new Set<string>();
  for (const mission of missions) {
    // The same game on two platforms counts once.
    if (!isOwned(mission.status) || seen.has(mission.game.id)) continue;
    seen.add(mission.game.id);
    for (const genre of genresOf(mission.game.genres)) {
      const entry = counts.get(genre) ?? { key: genre, label: GENRE_LABELS[genre], count: 0 };
      entry.count += 1;
      counts.set(genre, entry);
    }
  }
  return ranked(counts);
}
