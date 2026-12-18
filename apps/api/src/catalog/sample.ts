import {
  platformFamily,
  type CatalogGame,
  type DiscoverDto,
  type DiscoverShelfId,
  type GameIntelDto,
  type ShelfPageDto,
} from "@mission-complete/core";
import { slugify, sortPlatforms, type CatalogProvider } from "./provider";

/**
 * A small built-in catalog so the app runs without IGDB keys, and so tests don't need the network.
 * Platform ids follow IGDB's. It has no covers, play times, modes or intel: those come from IGDB.
 */

const PLATFORMS = {
  pc: { id: 6, name: "PC (Microsoft Windows)" },
  mac: { id: 14, name: "Mac" },
  linux: { id: 3, name: "Linux" },
  ps3: { id: 9, name: "PlayStation 3" },
  ps4: { id: 48, name: "PlayStation 4" },
  ps5: { id: 167, name: "PlayStation 5" },
  x360: { id: 12, name: "Xbox 360" },
  xone: { id: 49, name: "Xbox One" },
  xsx: { id: 169, name: "Xbox Series X|S" },
  switch: { id: 130, name: "Nintendo Switch" },
  wiiu: { id: 41, name: "Wii U" },
  android: { id: 34, name: "Android" },
  ios: { id: 39, name: "iOS" },
} as const;

type PlatformKey = keyof typeof PLATFORMS;

const RPG = "Role-playing (RPG)";
const ACTION = "Hack and slash/Beat 'em up";

// Name, release year, genres, platforms. Kept as a table, one game a line.
// prettier-ignore
const GAMES: readonly [string, number, string[], PlatformKey[]][] = [
  ["The Witcher 3: Wild Hunt", 2015, [RPG, "Adventure"], ["pc", "ps4", "xone", "switch", "ps5", "xsx"]],
  ["Elden Ring", 2022, [RPG, "Adventure"], ["pc", "ps4", "ps5", "xone", "xsx"]],
  ["Hades", 2020, [RPG, ACTION, "Indie"], ["pc", "mac", "switch", "ps4", "ps5", "xone", "xsx"]],
  ["Stardew Valley", 2016, ["Simulator", RPG, "Indie"], ["pc", "mac", "linux", "ps4", "xone", "switch", "android", "ios"]],
  ["Celeste", 2018, ["Platform", "Indie"], ["pc", "mac", "linux", "switch", "ps4", "xone"]],
  ["Hollow Knight", 2017, ["Platform", "Adventure", "Indie"], ["pc", "mac", "linux", "switch", "ps4", "xone"]],
  ["The Legend of Zelda: Breath of the Wild", 2017, ["Adventure", RPG], ["switch", "wiiu"]],
  ["The Legend of Zelda: Tears of the Kingdom", 2023, ["Adventure", RPG], ["switch"]],
  ["Super Mario Odyssey", 2017, ["Platform", "Adventure"], ["switch"]],
  ["Animal Crossing: New Horizons", 2020, ["Simulator"], ["switch"]],
  ["Mario Kart 8 Deluxe", 2017, ["Racing"], ["switch"]],
  ["Super Smash Bros. Ultimate", 2018, ["Fighting", "Platform"], ["switch"]],
  ["God of War", 2018, [ACTION, "Adventure"], ["ps4", "pc"]],
  ["Ghost of Tsushima", 2020, ["Adventure", ACTION], ["ps4", "ps5", "pc"]],
  ["Marvel's Spider-Man 2", 2023, ["Adventure", ACTION], ["ps5", "pc"]],
  ["Uncharted 4: A Thief's End", 2016, ["Shooter", "Adventure"], ["ps4", "ps5", "pc"]],
  ["Returnal", 2021, ["Shooter", "Adventure"], ["ps5", "pc"]],
  ["Halo Infinite", 2021, ["Shooter"], ["pc", "xone", "xsx"]],
  ["Forza Horizon 5", 2021, ["Racing", "Sport"], ["pc", "xone", "xsx", "ps5"]],
  ["Red Dead Redemption 2", 2018, ["Adventure", "Shooter"], ["ps4", "xone", "pc"]],
  ["Grand Theft Auto V", 2013, ["Adventure", "Shooter", "Racing"], ["ps3", "x360", "ps4", "xone", "pc", "ps5", "xsx"]],
  ["Minecraft", 2011, ["Simulator", "Adventure"], ["pc", "mac", "linux", "android", "ios", "x360", "ps3", "ps4", "xone", "switch", "wiiu"]],
  ["Cyberpunk 2077", 2020, [RPG, "Shooter"], ["pc", "ps4", "xone", "ps5", "xsx"]],
  ["Baldur's Gate 3", 2023, [RPG, "Strategy"], ["pc", "mac", "ps5", "xsx"]],
  ["Portal 2", 2011, ["Puzzle", "Platform", "Shooter"], ["pc", "mac", "linux", "ps3", "x360", "switch"]],
  ["Disco Elysium", 2019, [RPG, "Adventure", "Indie"], ["pc", "mac", "ps4", "ps5", "xone", "xsx", "switch"]],
  ["Hi-Fi Rush", 2023, [ACTION, "Music"], ["pc", "xsx", "ps5"]],
  ["Dead Cells", 2018, ["Platform", RPG, "Indie"], ["pc", "mac", "linux", "ps4", "xone", "switch", "android", "ios"]],
  ["Persona 5 Royal", 2019, [RPG, "Turn-based strategy (TBS)"], ["ps4", "ps5", "switch", "pc", "xone", "xsx"]],
  ["Final Fantasy VII Remake", 2020, [RPG, "Adventure"], ["ps4", "ps5", "pc"]],
  ["Genshin Impact", 2020, [RPG, "Adventure"], ["pc", "ps4", "ps5", "android", "ios", "xsx"]],
  ["Fortnite", 2017, ["Shooter"], ["pc", "mac", "ps4", "xone", "switch", "android", "ios", "ps5", "xsx"]],
  ["Rocket League", 2015, ["Racing", "Sport"], ["pc", "ps4", "xone", "switch"]],
  ["It Takes Two", 2021, ["Platform", "Adventure", "Puzzle"], ["pc", "ps4", "ps5", "xone", "xsx", "switch"]],
  ["Outer Wilds", 2019, ["Adventure", "Puzzle", "Indie"], ["pc", "xone", "ps4", "switch", "ps5", "xsx"]],
  ["Sekiro: Shadows Die Twice", 2019, ["Adventure", ACTION], ["pc", "ps4", "xone"]],
  ["Monster Hunter: World", 2018, [RPG, ACTION], ["ps4", "xone", "pc"]],
  ["Death Stranding", 2019, ["Adventure", "Shooter"], ["ps4", "pc", "ps5"]],
  ["Mass Effect Legendary Edition", 2021, [RPG, "Shooter"], ["pc", "ps4", "xone"]],
  ["Balatro", 2024, ["Card & Board Game", "Strategy", "Indie"], ["pc", "mac", "ps4", "ps5", "xone", "xsx", "switch", "android", "ios"]],
];

/** Games that never end, which the sample marks by hand. */
const ENDLESS = new Set(["Fortnite", "Rocket League"]);

const SAMPLE_GAMES: readonly CatalogGame[] = GAMES.map(
  ([name, releaseYear, genres, platforms], index) => ({
    id: `sample:${index + 1}`,
    source: "sample",
    name,
    slug: slugify(name),
    coverUrl: null,
    releaseYear,
    platforms: sortPlatforms(
      platforms.map((key) => ({ ...PLATFORMS[key], family: platformFamily(PLATFORMS[key].name) })),
    ),
    genres,
    timeToBeatHours: null,
    mainStoryHours: null,
    completionistHours: null,
    // Only the year is known, kept as the year's last day like IGDB does.
    releaseDate: `${releaseYear}-12-31`,
    releasePrecision: "year",
    modes: [],
    endless: ENDLESS.has(name),
    shutDown: false,
  }),
);

const byName = (names: readonly string[]) =>
  names.flatMap((name) => SAMPLE_GAMES.find((game) => game.name === name) ?? []);

/** Hand-picked lists for Acquire. The sample has no upcoming games, so it has no such list. */
const SHELVES: DiscoverDto["shelves"] = [
  {
    id: "popular",
    games: byName([
      "Fortnite",
      "Minecraft",
      "Grand Theft Auto V",
      "Baldur's Gate 3",
      "Stardew Valley",
      "Elden Ring",
      "Genshin Impact",
      "Cyberpunk 2077",
    ]),
  },
  {
    id: "new",
    games: [...SAMPLE_GAMES]
      .sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0))
      .slice(0, 8),
  },
  {
    id: "classics",
    games: byName([
      "The Legend of Zelda: Breath of the Wild",
      "The Witcher 3: Wild Hunt",
      "Red Dead Redemption 2",
      "Portal 2",
      "Persona 5 Royal",
      "Hades",
      "Outer Wilds",
      "Disco Elysium",
    ]),
  },
];

const normalize = (text: string) => slugify(text).replace(/-/g, " ");

export class SampleCatalog implements CatalogProvider {
  readonly source = "sample";

  search(query: string): Promise<CatalogGame[]> {
    const words = normalize(query).split(" ").filter(Boolean);
    if (words.length === 0) return Promise.resolve([]);
    const phrase = words.join(" ");
    const matches = SAMPLE_GAMES.filter((game) => {
      const name = normalize(game.name);
      return words.every((word) => name.includes(word));
    }).sort(
      (a, b) =>
        Number(normalize(b.name).startsWith(phrase)) -
          Number(normalize(a.name).startsWith(phrase)) ||
        (b.releaseYear ?? 0) - (a.releaseYear ?? 0),
    );
    return Promise.resolve(matches.slice(0, 20));
  }

  getGame(id: string): Promise<CatalogGame | null> {
    return Promise.resolve(SAMPLE_GAMES.find((game) => game.id === id) ?? null);
  }

  getGames(ids: readonly string[]): Promise<CatalogGame[]> {
    return Promise.resolve(SAMPLE_GAMES.filter((game) => ids.includes(game.id)));
  }

  discover(): Promise<Omit<DiscoverDto, "source">> {
    return Promise.resolve({ shelves: SHELVES, trending: [] });
  }

  /** The sample's lists are short: one page each. */
  browse(shelf: DiscoverShelfId, page: number): Promise<Omit<ShelfPageDto, "source" | "shelf">> {
    const games = page === 0 ? (SHELVES.find((entry) => entry.id === shelf)?.games ?? []) : [];
    return Promise.resolve({ games, hasMore: false });
  }

  getIntel(): Promise<GameIntelDto | null> {
    return Promise.resolve(null);
  }
}
