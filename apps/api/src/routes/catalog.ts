import { zValidator } from "@hono/zod-validator";
import type {
  CatalogGame,
  CatalogSearchDto,
  DiscoverDto,
  GameIntelDto,
  ShelfPageDto,
} from "@mission-complete/core";
import {
  catalogGameIdSchema,
  catalogSearchSchema,
  shelfPageSchema,
  shelfParamsSchema,
} from "@mission-complete/core/schemas";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context";
import { notFound } from "../errors";
import { onInvalid } from "../validation";

const gameParams = z.object({ id: catalogGameIdSchema });

export const catalogRoutes = new Hono<AppEnv>()
  .get("/search", zValidator("query", catalogSearchSchema, onInvalid), async (c) => {
    const { q } = c.req.valid("query");
    const results = await c.var.catalog.search(q);
    c.header("Cache-Control", "private, max-age=300");
    return c.json<CatalogSearchDto>({ source: c.var.catalog.source, results });
  })
  .get("/discover", async (c) => {
    const discovery = await c.var.catalog.discover(c.var.now);
    c.header("Cache-Control", "private, max-age=1800");
    return c.json<DiscoverDto>({ source: c.var.catalog.source, ...discovery });
  })
  .get(
    "/discover/:shelf",
    zValidator("param", shelfParamsSchema, onInvalid),
    zValidator("query", shelfPageSchema, onInvalid),
    async (c) => {
      const { shelf } = c.req.valid("param");
      const { page } = c.req.valid("query");
      const result = await c.var.catalog.browse(shelf, page, c.var.now);
      c.header("Cache-Control", "private, max-age=1800");
      return c.json<ShelfPageDto>({ source: c.var.catalog.source, shelf, ...result });
    },
  )
  .get("/games/:id", zValidator("param", gameParams, onInvalid), async (c) => {
    const game = await c.var.catalog.getGame(c.req.valid("param").id);
    if (!game) throw notFound("That game isn't in the catalog.");
    return c.json<CatalogGame>(game);
  })
  // Null when the catalog has no trivia for the game, which is normal for the sample catalog.
  .get("/games/:id/intel", zValidator("param", gameParams, onInvalid), async (c) => {
    const intel = await c.var.catalog.getIntel(c.req.valid("param").id);
    c.header("Cache-Control", "private, max-age=3600");
    return c.json<GameIntelDto | null>(intel);
  });
