import { describe, expect, it } from "vitest";
import type { GameIntelDto } from "../src/contracts";
import { gameTidbits, stableHash } from "../src/intel";

const NOW = new Date("2026-12-13T12:00:00Z");

const EMPTY: GameIntelDto = {
  id: "igdb:1",
  summary: null,
  developers: [],
  publishers: [],
  engines: [],
  series: null,
  criticScore: null,
  criticReviews: 0,
  playerScore: null,
  playerRatings: 0,
  followers: 0,
  awards: [],
  workingTitles: [],
  nicknames: [],
  languages: 0,
  perspectives: [],
  themes: [],
  maxPlayers: null,
  crowdfunded: false,
  petTheDog: false,
  similar: [],
  heroUrl: null,
};

// Out, but too recently for its age to be news.
const OUT = { releaseDate: "2024-03-26", releasePrecision: "day" } as const;
const text = (release: Parameters<typeof gameTidbits>[0], intel: Partial<GameIntelDto>) =>
  gameTidbits(release, { ...EMPTY, ...intel }, NOW).map((tidbit) => tidbit.text);

describe("gameTidbits", () => {
  it("has nothing to say without intel", () => {
    expect(text({ releaseDate: null, releasePrecision: null }, {})).toEqual([]);
  });

  it("leads with awards", () => {
    expect(
      text(OUT, {
        awards: [
          { award: "Best Family Game", won: true },
          { award: "Game of the Year", won: true },
          { award: "Best Narrative", won: false },
        ],
        engines: ["Unreal Engine 4"],
      })[0],
    ).toBe("Won Game of the Year at The Game Awards, and 1 more award.");
    expect(text(OUT, { awards: [{ award: "Best Debut Indie Game", won: false }] })).toEqual([
      "Nominated for Best Debut Indie Game at The Game Awards.",
    ]);
  });

  it("tells who made it, and skips engines without a name", () => {
    expect(text(OUT, { developers: ["Team Cherry"], publishers: ["Team Cherry"] })).toEqual([
      "Made and published by Team Cherry.",
    ]);
    expect(
      text(OUT, {
        developers: ["FromSoftware"],
        publishers: ["Bandai Namco Entertainment", "FromSoftware"],
        engines: ["In-house engine"],
      }),
    ).toEqual(["Made by FromSoftware, published by Bandai Namco Entertainment."]);
  });

  it("knows the trivia: working titles, nicknames and the dog", () => {
    expect(
      text(OUT, { workingTitles: ["Project Ares"], nicknames: ["BotW"], petTheDog: true }),
    ).toEqual([
      "Its working title was Project Ares.",
      "You can pet the dog.",
      "Players call it BotW.",
    ]);
  });

  it("counts down to games that aren't out", () => {
    expect(
      text({ releaseDate: "2028-12-31", releasePrecision: "year" }, { followers: 25 }),
    ).toEqual(["Coming 2028. 25 players are following it."]);
    expect(text({ releaseDate: null, releasePrecision: "tba" }, {})).toEqual([
      "Announced, with no release date yet.",
    ]);
  });

  it("puts a plain age after the better stories", () => {
    expect(
      text(
        { releaseDate: "2017-02-24", releasePrecision: "day" },
        { crowdfunded: true, criticScore: 87, criticReviews: 40, developers: ["Team Cherry"] },
      ),
    ).toEqual([
      "Players crowdfunded it.",
      "Critics scored it 87/100.",
      "Came out 9 years ago, in 2017.",
      "Made by Team Cherry.",
    ]);
  });

  it("celebrates birthdays, and the age of older games", () => {
    expect(text({ releaseDate: "2017-12-15", releasePrecision: "day" }, {})).toEqual([
      "Turns 9 this week. Happy birthday!",
    ]);
    expect(text({ releaseDate: "2017-02-24", releasePrecision: "day" }, {})).toEqual([
      "Came out 9 years ago, in 2017.",
    ]);
    expect(text({ releaseDate: "2016-12-31", releasePrecision: "day" }, {})).toEqual([
      "Came out 9 years ago, in 2016.",
    ]);
    expect(text({ releaseDate: "2021-03-26", releasePrecision: "day" }, {})).toEqual([
      "Came out 5 years ago, in 2021.",
    ]);
    expect(text(OUT, {})).toEqual([]);
    expect(text({ releaseDate: "2016-12-31", releasePrecision: "year" }, {})).toEqual([]);
  });

  it("only quotes scores with enough reviews behind them", () => {
    expect(
      text(OUT, { criticScore: 97, criticReviews: 2, playerScore: 93, playerRatings: 10 }),
    ).toEqual([]);
    expect(
      text(OUT, { criticScore: 97, criticReviews: 10, playerScore: 93, playerRatings: 2379 }),
    ).toContain("Players rate it 93/100, from 2,379 ratings.");
  });
});

describe("stableHash", () => {
  it("gives the same number for the same text", () => {
    expect(stableHash("2026-12-13")).toBe(stableHash("2026-12-13"));
    expect(stableHash("2026-12-13")).not.toBe(stableHash("2026-12-14"));
  });
});
