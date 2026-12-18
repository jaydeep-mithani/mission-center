import { zValidator } from "@hono/zod-validator";
import type {
  DeletedMissionDto,
  MissionListDto,
  MissionResultDto,
  ProfileDto,
} from "@mission-complete/core";
import { debriefSchema, newMissionSchema } from "@mission-complete/core/schemas";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { readSession } from "../auth";
import type { AppEnv, Player } from "../context";
import { ApiError } from "../errors";
import { ensureHandle } from "../handles";
import { createMission, debriefMission, deleteMission, listMissions } from "../services/missions";
import { getProfile } from "../services/profile";
import { onInvalid } from "../validation";

const missionParams = z.object({ id: z.uuid("That isn't a mission id.") });

function signedIn(c: Context<AppEnv>): Player {
  const { player } = c.var;
  if (!player) {
    throw new ApiError(401, "signed_out", "Continue as a guest or sign in to open your hangar.");
  }
  return player;
}

const scope = (c: Context<AppEnv>) => ({
  player: signedIn(c),
  now: c.var.now,
  timeZone: c.var.timeZone,
});

/** Everything about the signed-in player. Answers 401 when nobody is signed in. */
export const meRoutes = new Hono<AppEnv>()
  .use(async (c, next) => {
    const { player, needsHandle, cookies } = await readSession(c.var.auth(), c.req.raw.headers);
    c.set("player", player);
    const { id, callsign } = signedIn(c);
    if (needsHandle) await ensureHandle(c.var.db, { id, name: callsign });
    await next();
    c.header("Cache-Control", "no-store");
    for (const cookie of cookies) c.header("Set-Cookie", cookie, { append: true });
  })
  .get("/", async (c) => {
    return c.json<ProfileDto>(await getProfile(c.var.db, signedIn(c), c.var.now, c.var.timeZone));
  })
  .get("/missions", async (c) => {
    const { db, catalog, now, background } = c.var;
    const missions = await listMissions(db, catalog, signedIn(c).id, { now, background });
    return c.json<MissionListDto>({ missions });
  })
  .post("/missions", zValidator("json", newMissionSchema, onInvalid), async (c) => {
    const result = await createMission(c.var.db, c.var.catalog, c.req.valid("json"), scope(c));
    return c.json<MissionResultDto>(result, 201);
  })
  .post(
    "/missions/:id/debriefs",
    zValidator("param", missionParams, onInvalid),
    zValidator("json", debriefSchema, onInvalid),
    async (c) => {
      const { id } = c.req.valid("param");
      const result = await debriefMission(
        c.var.db,
        c.var.catalog,
        id,
        c.req.valid("json"),
        scope(c),
      );
      return c.json<MissionResultDto>(result);
    },
  )
  .delete("/missions/:id", zValidator("param", missionParams, onInvalid), async (c) => {
    const { id } = c.req.valid("param");
    return c.json<DeletedMissionDto>(await deleteMission(c.var.db, id, signedIn(c)));
  });
