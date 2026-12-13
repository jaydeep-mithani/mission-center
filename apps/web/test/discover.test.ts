import type { CatalogGame } from "@mission-complete/core";
import { describe, expect, it } from "vitest";
import { SEARCH_EXAMPLES, mergeShelfPages, searchIdeas } from "../src/lib/discover";

const game = (id: string) => ({ id, name: id }) as CatalogGame;

describe("search ideas", () => {
  it("suggests what players are looking up, in IGDB's order", () => {
    const trending = [
      { id: "igdb:1", name: "Grand Theft Auto VI" },
      { id: "igdb:2", name: "Fortnite" },
    ];
    expect(searchIdeas(trending, false)).toEqual({
      heading: "Trending",
      ideas: ["Grand Theft Auto VI", "Fortnite"],
    });
  });

  it("falls back to examples when the catalog can't say, but not while it's still asking", () => {
    expect(searchIdeas([], false)).toEqual({ heading: "Try", ideas: SEARCH_EXAMPLES });
    expect(searchIdeas(undefined, false).ideas).toEqual(SEARCH_EXAMPLES);
    expect(searchIdeas(undefined, true).ideas).toEqual([]);
  });
});

describe("list pages", () => {
  it("joins pages, keeping a game where it first turned up", () => {
    const pages = [{ games: [game("a"), game("b")] }, { games: [game("b"), game("c")] }];
    expect(mergeShelfPages(pages).map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(mergeShelfPages([])).toEqual([]);
  });
});
