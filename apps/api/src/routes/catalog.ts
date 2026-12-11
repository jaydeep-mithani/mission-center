import { zValidator } from "@hono/zod-validator";
import {
  catalogGameIdSchema,
  catalogSearchSchema,
  type CatalogGame,
  type CatalogSearchDto,
} from "@mission-complete/core";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context";
import { notFound } from "../errors";
import { onInvalid } from "../validation";

export const catalogRoutes = new Hono<AppEnv>()
  .get("/search", zValidator("query", catalogSearchSchema, onInvalid), async (c) => {
    const { q } = c.req.valid("query");
    const results = await c.var.catalog.search(q);
    c.header("Cache-Control", "private, max-age=300");
    return c.json<CatalogSearchDto>({ source: c.var.catalog.source, results });
  })
  .get(
    "/games/:id",
    zValidator("param", z.object({ id: catalogGameIdSchema }), onInvalid),
    async (c) => {
      const game = await c.var.catalog.getGame(c.req.valid("param").id);
      if (!game) throw notFound("That game isn't in the catalog.");
      return c.json<CatalogGame>(game);
    },
  );
