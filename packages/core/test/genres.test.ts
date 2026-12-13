import { describe, expect, it } from "vitest";
import { genresCovered, genresOf } from "../src/genres";

describe("genresOf", () => {
  it("groups IGDB's genres and skips names it doesn't know", () => {
    expect(
      genresOf(["Role-playing (RPG)", "Turn-based strategy (TBS)", "Tactical", "Mystery"]),
    ).toEqual(["rpg", "strategy"]);
    expect(genresOf([])).toEqual([]);
  });
});

describe("genresCovered", () => {
  it("counts each game for one genre only", () => {
    expect(genresCovered([["rpg", "hack-and-slash", "indie"]])).toBe(1);
    expect(genresCovered([["rpg"], ["rpg"], ["rpg"]])).toBe(1);
    expect(genresCovered([])).toBe(0);
  });

  it("moves a game to another of its genres to make room", () => {
    // The first game takes "rpg", then gives it up for "shooter" when the second needs it.
    expect(genresCovered([["rpg", "shooter"], ["rpg"]])).toBe(2);
    expect(genresCovered([["rpg", "shooter"], ["rpg", "puzzle"], ["shooter"]])).toBe(3);
  });
});
