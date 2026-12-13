import type { GameIntelDto } from "@mission-complete/core";
import { IMAGE_URL, isTrackable } from "./igdb-common";

/** What IGDB knows about a game beyond its catalog entry, for the intel panels. */
export const INTEL_FIELDS = [
  "summary",
  "aggregated_rating",
  "aggregated_rating_count",
  "rating",
  "rating_count",
  "hypes",
  "involved_companies.company.name",
  "involved_companies.developer",
  "involved_companies.publisher",
  "game_engines.name",
  "collections.name",
  "collections.games.game_type",
  "themes.name",
  "player_perspectives.name",
  "keywords.name",
  "similar_games.name",
  "similar_games.cover.image_id",
  "similar_games.game_type",
  "similar_games.platforms",
  "alternative_names.name",
  "alternative_names.comment",
  "language_supports.language",
  "multiplayer_modes.onlinemax",
  "artworks.image_id",
  "artworks.width",
  "artworks.height",
  "screenshots.image_id",
].join(", ");

export interface IgdbIntel {
  id: number;
  summary?: string;
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  rating?: number;
  rating_count?: number;
  hypes?: number;
  involved_companies?: { company?: { name?: string }; developer?: boolean; publisher?: boolean }[];
  game_engines?: { name: string }[];
  collections?: { name: string; games?: { game_type?: number }[] }[];
  themes?: { name: string }[];
  player_perspectives?: { name: string }[];
  keywords?: { name: string }[];
  similar_games?: {
    id: number;
    name: string;
    cover?: { image_id?: string };
    game_type?: number;
    platforms?: number[];
  }[];
  alternative_names?: { name: string; comment?: string }[];
  language_supports?: { language?: number }[];
  multiplayer_modes?: { onlinemax?: number }[];
  artworks?: { image_id: string; width?: number; height?: number }[];
  screenshots?: { image_id: string }[];
}

/** "the game awards - game of the year - winner", one of IGDB's keywords. */
const GAME_AWARDS = /^the game awards - (.+) - (winner|nominee)$/;
const SMALL_WORDS = new Set(["a", "an", "and", "by", "for", "in", "of", "on", "or", "the", "to"]);
/** Each word capitalized, except small ones: "game of the year" becomes "Game of the Year". */
function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

function awardsOf(keywords: readonly string[]): GameIntelDto["awards"] {
  const awards = new Map<string, boolean>();
  for (const keyword of keywords) {
    const match = GAME_AWARDS.exec(keyword);
    if (!match?.[1]) continue;
    const award = titleCase(match[1]);
    // A winner was a nominee first: keep the win.
    awards.set(award, (awards.get(award) ?? false) || match[2] === "winner");
  }
  return [...awards].map(([award, won]) => ({ award, won }));
}

const unique = (names: readonly (string | undefined)[]) => [
  ...new Set(names.filter((name): name is string => Boolean(name))),
];

/** Printable ASCII, so nicknames are ones every player can read: "BotW" rather than "젤다 야숨". */
const LATIN = /^[\x20-\x7e]+$/;

/** A wide piece of art makes a good backdrop. Without one, the first screenshot does. */
function heroOf(game: IgdbIntel): string | null {
  const wide = game.artworks?.find(
    (art) => art.width && art.height && art.width >= art.height * 1.6,
  );
  const imageId = wide?.image_id ?? game.screenshots?.[0]?.image_id;
  return imageId ? `${IMAGE_URL}/t_screenshot_big/${imageId}.jpg` : null;
}

/** Main games only: series lists on IGDB include DLC, bundles and editions too. */
const MAIN_GAME = 0;

export function toGameIntel(game: IgdbIntel): GameIntelDto {
  const companies = game.involved_companies ?? [];
  const keywords = (game.keywords ?? []).map((keyword) => keyword.name.toLowerCase());
  const names = game.alternative_names ?? [];
  const namesFor = (comment: RegExp) =>
    names.filter((name) => comment.test(name.comment ?? "")).map((name) => name.name);
  // The biggest series it's in: Breath of the Wild is in "The Legend of Zelda" and its own.
  const series = (game.collections ?? [])
    .map((collection) => ({
      name: collection.name,
      games: (collection.games ?? []).filter((entry) => entry.game_type === MAIN_GAME).length,
    }))
    .sort((a, b) => b.games - a.games)[0];
  const maxPlayers = Math.max(
    0,
    ...(game.multiplayer_modes ?? []).map((mode) => mode.onlinemax ?? 0),
  );

  return {
    id: `igdb:${game.id}`,
    summary: game.summary?.trim() || null,
    developers: unique(
      companies.filter((entry) => entry.developer).map((entry) => entry.company?.name),
    ),
    publishers: unique(
      companies.filter((entry) => entry.publisher).map((entry) => entry.company?.name),
    ),
    engines: unique((game.game_engines ?? []).map((engine) => engine.name)),
    series: series && series.games > 0 ? series : null,
    criticScore: game.aggregated_rating_count ? Math.round(game.aggregated_rating ?? 0) : null,
    criticReviews: game.aggregated_rating_count ?? 0,
    playerScore: game.rating_count ? Math.round(game.rating ?? 0) : null,
    playerRatings: game.rating_count ?? 0,
    followers: game.hypes ?? 0,
    awards: awardsOf(keywords),
    workingTitles: unique(namesFor(/working title/i)),
    nicknames: unique(
      namesFor(/^(acronym|abbreviation)$/i).filter((name) => LATIN.test(name)),
    ).sort((a, b) => a.length - b.length),
    languages: new Set((game.language_supports ?? []).map((entry) => entry.language)).size,
    perspectives: unique((game.player_perspectives ?? []).map((entry) => entry.name)),
    themes: unique((game.themes ?? []).map((entry) => entry.name)),
    maxPlayers: maxPlayers > 0 ? maxPlayers : null,
    crowdfunded: keywords.some(
      (keyword) => keyword.startsWith("crowdfund") || keyword === "crowd funded",
    ),
    petTheDog: keywords.includes("you can pet the dog"),
    similar: (game.similar_games ?? [])
      .filter((similar) => isTrackable(similar))
      .slice(0, 8)
      .map((similar) => ({
        id: `igdb:${similar.id}`,
        name: similar.name,
        coverUrl: similar.cover?.image_id
          ? `${IMAGE_URL}/t_cover_big/${similar.cover.image_id}.jpg`
          : null,
      })),
    heroUrl: heroOf(game),
  };
}
