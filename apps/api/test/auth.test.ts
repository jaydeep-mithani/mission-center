import { readFileSync } from "node:fs";
import {
  SIGN_IN_PROVIDERS,
  type HealthDto,
  type MissionListDto,
  type ProfileDto,
} from "@mission-complete/core";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { providerKeysFromEnv } from "../src/auth";
import { missions, playerAchievements, players, sessions, users } from "../src/db/schema";
import { createTestApi, type TestApi, type TestPlayer } from "./helpers";

const PROVIDERS = {
  discord: { clientId: "discord-client", clientSecret: "discord-secret" },
  twitch: { clientId: "twitch-client", clientSecret: "twitch-secret" },
};

let api: TestApi;

beforeAll(async () => {
  api = await createTestApi({ providers: PROVIDERS });
});

afterAll(async () => {
  await api.close();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );

/**
 * Signs in with Discord the way a browser does: the app asks for Discord's sign-in page, and
 * Discord sends the player back with a code. Discord's side is faked: it answers as the
 * account given.
 */
async function signInWithDiscord(
  player: Pick<TestPlayer, "call">,
  account: { id: string; name: string; email: string },
) {
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://discord.com/api/oauth2/token")) {
      return json({
        access_token: "discord-access-token",
        token_type: "Bearer",
        expires_in: 604800,
        refresh_token: "discord-refresh-token",
        scope: "identify email",
      });
    }
    // The @ arrives encoded.
    if (url.startsWith("https://discord.com/api/users/%40me")) {
      return json({
        id: account.id,
        username: account.name.toLowerCase(),
        global_name: account.name,
        avatar: null,
        discriminator: "0",
        email: account.email,
        verified: true,
      });
    }
    return Promise.reject(new Error(`Unexpected request to ${url}`));
  });

  const start = await player.call<{ url: string }>("POST", "/api/auth/sign-in/social", {
    provider: "discord",
    callbackURL: "/",
  });
  expect(start.status).toBe(200);
  const state = new URL(start.body.url).searchParams.get("state");
  const back = await player.call("GET", `/api/auth/callback/discord?code=a-code&state=${state}`);
  expect(back.status).toBe(302);
  expect(back.headers.get("location")).toBe("/");
}

async function addMission(player: Pick<TestPlayer, "call">, gameId: string) {
  const response = await player.call("POST", "/api/me/missions", { gameId, platformId: 6 });
  expect(response.status).toBe(201);
}

const gameIds = async (player: Pick<TestPlayer, "call">) => {
  const response = await player.call<MissionListDto>("GET", "/api/me/missions");
  return response.body.missions.map((mission) => mission.game.id);
};

const userExists = async (id: string) =>
  (await api.db.select({ id: users.id }).from(users).where(eq(users.id, id))).length > 0;

describe("sign-in", () => {
  it("lists the providers that have keys", async () => {
    const response = await api.anonymous<HealthDto>("GET", "/api/health");
    expect(response.body.signIn).toEqual(["discord", "twitch"]);
  });

  it("lets guests start straight away", async () => {
    const guest = await api.newGuest();
    const response = await guest.call<ProfileDto>("GET", "/api/me");
    expect(response.status).toBe(200);
    expect(response.body.callsign).toBe("Guest");
  });

  it("keeps guests for a year after their last visit", async () => {
    // Guests can't sign back in, so a session that ends takes their progress with it.
    const day = 24 * 60 * 60 * 1000;
    const guest = await api.newGuest();
    const daysLeft = async () => {
      const [session] = await api.db.select().from(sessions).where(eq(sessions.userId, guest.id));
      return (session!.expiresAt.getTime() - Date.now()) / day;
    };
    expect(await daysLeft()).toBeGreaterThan(364);

    // Back after 300 days away, which starts the year again, for the cookie too.
    await api.db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + 65 * day) })
      .where(eq(sessions.userId, guest.id));
    const visit = await guest.call("GET", "/api/me");
    expect(visit.status).toBe(200);
    expect(visit.headers.getSetCookie().join()).toContain("Max-Age=31536000");
    expect(await daysLeft()).toBeGreaterThan(364);
  });

  it("moves a guest's progress to the account they sign in with", async () => {
    const guest = await api.newGuest();
    await addMission(guest, "sample:1");
    const before = await guest.call<ProfileDto>("GET", "/api/me");

    await signInWithDiscord(guest, {
      id: "100000000000000001",
      name: "Ada",
      email: "ada@example.com",
    });

    const after = await guest.call<ProfileDto>("GET", "/api/me");
    expect(after.body.callsign).toBe("Ada");
    expect(after.body.level.xp).toBe(before.body.level.xp);
    expect(after.body.achievements).toEqual(before.body.achievements);
    expect(await gameIds(guest)).toEqual(["sample:1"]);
    expect(await userExists(guest.id)).toBe(false);
  });

  it("gives accounts from sign-in providers a handle made from their name", async () => {
    const browser = api.newBrowser();
    await signInWithDiscord(browser, {
      id: "100000000000000042",
      name: "Grace Hopper",
      email: "grace.hopper@example.com",
    });
    const session = await browser.call<{ user: { username: string; displayUsername: string } }>(
      "GET",
      "/api/auth/get-session",
    );
    expect(session.body.user).toMatchObject({
      username: "grace_hopper",
      displayUsername: "Grace_Hopper",
    });
  });

  it("keeps an account's own progress when a guest signs in to it", async () => {
    const account = { id: "100000000000000002", name: "Grace", email: "grace@example.com" };
    const firstDevice = api.newBrowser();
    await signInWithDiscord(firstDevice, account);
    await addMission(firstDevice, "sample:2");

    const guest = await api.newGuest();
    await addMission(guest, "sample:3");
    await signInWithDiscord(guest, account);

    expect(await gameIds(guest)).toEqual(["sample:2"]);
    expect(await userExists(guest.id)).toBe(false);
    const leftovers = await api.db.select().from(missions).where(eq(missions.playerId, guest.id));
    expect(leftovers).toEqual([]);
  });

  it("signs out", async () => {
    const browser = api.newBrowser();
    await signInWithDiscord(browser, {
      id: "100000000000000003",
      name: "Linus",
      email: "linus@example.com",
    });
    expect((await browser.call("GET", "/api/me")).status).toBe(200);
    expect((await browser.call("POST", "/api/auth/sign-out")).status).toBe(200);
    expect((await browser.call("GET", "/api/me")).status).toBe(401);
  });

  it("deletes an account with everything logged", async () => {
    const browser = api.newBrowser();
    await signInWithDiscord(browser, {
      id: "100000000000000004",
      name: "Margaret",
      email: "margaret@example.com",
    });
    await addMission(browser, "sample:1");
    const profile = await browser.call<ProfileDto>("GET", "/api/me");
    expect(profile.status).toBe(200);
    const [user] = await api.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "margaret@example.com"));

    expect((await browser.call("POST", "/api/auth/delete-user", {})).status).toBe(200);
    expect(await userExists(user!.id)).toBe(false);
    expect(await api.db.select().from(players).where(eq(players.id, user!.id))).toEqual([]);
    expect((await browser.call("GET", "/api/me")).status).toBe(401);
  });

  it("asks for a recent sign-in before deleting an account, with that account's own methods", async () => {
    const browser = api.newBrowser();
    await signInWithDiscord(browser, {
      id: "100000000000000005",
      name: "Hedy",
      email: "hedy@example.com",
    });
    const [user] = await api.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "hedy@example.com"));
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await api.db
      .update(sessions)
      .set({ createdAt: twoDaysAgo })
      .where(eq(sessions.userId, user!.id));

    // The web app looks for this code, then offers only the methods listed below.
    const refused = await browser.call<{ code: string }>("POST", "/api/auth/delete-user", {});
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("SESSION_EXPIRED");
    expect(await userExists(user!.id)).toBe(true);

    const linked = await browser.call<{ providerId: string }[]>("GET", "/api/auth/list-accounts");
    expect(linked.body.map((account) => account.providerId)).toEqual(["discord"]);
  });

  it("starts a new guest when the last one was deleted on another device", async () => {
    const guest = await api.newGuest();
    // This browser still has the deleted guest's cookies.
    await api.db.delete(users).where(eq(users.id, guest.id));

    const again = await guest.call<{ user: { id: string } }>("POST", "/api/auth/sign-in/anonymous");
    expect(again.status).toBe(200);
    expect(again.body.user.id).not.toBe(guest.id);
  });

  it("lets a guest start over, deleting their progress", async () => {
    const guest = await api.newGuest();
    await addMission(guest, "sample:1");

    expect((await guest.call("POST", "/api/auth/delete-anonymous-user", {})).status).toBe(200);
    expect(await userExists(guest.id)).toBe(false);
    expect(await api.db.select().from(missions).where(eq(missions.playerId, guest.id))).toEqual([]);
    expect((await guest.call("GET", "/api/me")).status).toBe(401);
  });
});

describe("sign-in keys", () => {
  it("offers a provider once both of its keys are set", () => {
    const keys = providerKeysFromEnv({
      AUTH_GOOGLE_CLIENT_ID: "google-client",
      AUTH_GOOGLE_CLIENT_SECRET: "google-secret",
      AUTH_DISCORD_CLIENT_ID: "discord-client",
      AUTH_DISCORD_CLIENT_SECRET: "",
      // From Twitch too, but these are for game data.
      IGDB_CLIENT_ID: "igdb-client",
      IGDB_CLIENT_SECRET: "igdb-secret",
    });
    expect(keys).toEqual({ google: { clientId: "google-client", clientSecret: "google-secret" } });
  });

  it.each([".env.example", ".dev.vars.example"])("reads the names in %s", (template) => {
    const text = readFileSync(new URL(`../${template}`, import.meta.url), "utf8");
    const names = [...text.matchAll(/^([A-Z_]+)=/gm)].map((match) => match[1]!);
    const filledIn = Object.fromEntries(names.map((name) => [name, `value of ${name}`]));
    expect(Object.keys(providerKeysFromEnv(filledIn))).toEqual([...SIGN_IN_PROVIDERS]);
  });
});

describe("the dev server's log", () => {
  it("leaves out the code a sign-in provider sends back", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const app = createApp({ log: true, provide: (c) => Promise.resolve(c.body(null, 204)) });
    await app.request("/api/auth/callback/google?code=one-time-code&state=a-state");
    const lines = log.mock.calls.flat().join("\n");
    expect(lines).toContain("GET /api/auth/callback/google");
    expect(lines).not.toMatch(/one-time-code|a-state/);
  });
});

describe("progress from before accounts", () => {
  it("goes to the first user created", async () => {
    const local = await createTestApi({ adoptPlayerId: "local-player" });
    try {
      // What the accounts migration leaves behind: the old player, as a guest nobody can sign in as.
      await local.db.insert(users).values({
        id: "local-player",
        name: "Player One",
        email: "local-player@before-accounts.invalid",
        isAnonymous: true,
      });
      await local.db.insert(players).values({ id: "local-player", callsign: "Player One", xp: 25 });
      await local.db
        .insert(playerAchievements)
        .values({ playerId: "local-player", achievementId: "first-contact" });

      const first = await local.newGuest();
      const profile = await first.call<ProfileDto>("GET", "/api/me");
      expect(profile.body.level.xp).toBe(25);
      expect(profile.body.achievements.map((achievement) => achievement.id)).toEqual([
        "first-contact",
      ]);
      const leftover = await local.db.select().from(users).where(eq(users.id, "local-player"));
      expect(leftover).toEqual([]);

      const second = await local.newGuest();
      const fresh = await second.call<ProfileDto>("GET", "/api/me");
      expect(fresh.body.level.xp).toBe(0);
    } finally {
      await local.close();
    }
  });
});
