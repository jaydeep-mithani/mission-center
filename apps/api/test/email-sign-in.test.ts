import type { HealthDto, MissionListDto, ProfileDto } from "@mission-complete/core";
import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CODES_PER_ADDRESS_PER_HOUR } from "../src/auth";
import { rateLimits, sessions, users } from "../src/db/schema";
import { codeEmail, emailChangedEmail, maskEmail } from "../src/email/templates";
import { freeHandle, handleBase } from "../src/handles";
import { createTestApi, SITE, type TestApi, type TestPlayer } from "./helpers";

let api: TestApi;

beforeAll(async () => {
  api = await createTestApi();
});

afterAll(async () => {
  await api.close();
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface SessionBody {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    username: string | null;
    displayUsername: string | null;
  };
}

const sessionOf = async (player: Pick<TestPlayer, "call">) =>
  (await player.call<SessionBody | null>("GET", "/api/auth/get-session")).body?.user ?? null;

const userCount = async (email: string) =>
  (await api.db.select({ id: users.id }).from(users).where(eq(users.email, email))).length;

async function sendCode(player: Pick<TestPlayer, "call">, email: string, type = "sign-in") {
  return player.call<{ success?: boolean; code?: string }>(
    "POST",
    "/api/auth/email-otp/send-verification-otp",
    { email, type },
  );
}

describe("email sign-in", () => {
  it("is offered when the server can send codes", async () => {
    const health = await api.anonymous<HealthDto>("GET", "/api/health");
    expect(health.body.email).toBe(true);
    expect(health.body.turnstileSiteKey).toBeNull();

    const silent = await createTestApi({ email: false });
    try {
      const without = await silent.anonymous<HealthDto>("GET", "/api/health");
      expect(without.body.email).toBe(false);
    } finally {
      await silent.close();
    }
  });

  it("creates an account with a code, named as the form asked", async () => {
    const browser = api.newBrowser();
    const signedIn = await api.signInWithCode(browser, "ada@example.com", {
      name: "  Ada   Lovelace ",
      username: "Ada_L",
    });
    expect(signedIn.status).toBe(200);

    const user = await sessionOf(browser);
    expect(user).toMatchObject({
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      username: "ada_l",
      displayUsername: "Ada_L",
    });
    const profile = await browser.call<ProfileDto>("GET", "/api/me");
    expect(profile.body.callsign).toBe("Ada Lovelace");
  });

  it("sends a code to any address, and says the same whether it has an account or not", async () => {
    const browser = api.newBrowser();
    await api.signInWithCode(api.newBrowser(), "known@example.com", { name: "Known" });

    const known = await sendCode(browser, "known@example.com");
    const unknown = await sendCode(browser, "nobody-yet@example.com");
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(api.mailer.lastCode("nobody-yet@example.com")).toMatch(/^\d{6}$/);
    // Nothing is created until the code comes back.
    expect(await userCount("nobody-yet@example.com")).toBe(0);
  });

  it("signs in to the account an address already has, changing nothing", async () => {
    const first = api.newBrowser();
    await api.signInWithCode(first, "grace@example.com", { name: "Grace", username: "Grace" });
    const original = await sessionOf(first);

    // Someone uses Create account with the same address: once the code proves it's theirs, they're
    // in the existing account, as it was.
    const second = api.newBrowser();
    const again = await api.signInWithCode(second, "grace@example.com", {
      name: "Someone Else",
      username: "Someone_Else",
    });
    expect(again.status).toBe(200);
    const user = await sessionOf(second);
    expect(user?.id).toBe(original?.id);
    expect(user?.name).toBe("Grace");
    expect(user?.username).toBe("grace");
    expect(await userCount("grace@example.com")).toBe(1);
  });

  it("moves a guest's progress to the account they create with a code", async () => {
    const guest = await api.newGuest();
    const added = await guest.call("POST", "/api/me/missions", {
      gameId: "sample:1",
      platformId: 6,
    });
    expect(added.status).toBe(201);
    const before = await guest.call<ProfileDto>("GET", "/api/me");

    const signedIn = await api.signInWithCode(guest, "hedy@example.com", { name: "Hedy" });
    expect(signedIn.status).toBe(200);

    const after = await guest.call<ProfileDto>("GET", "/api/me");
    expect(after.body.callsign).toBe("Hedy");
    expect(after.body.level.xp).toBe(before.body.level.xp);
    const list = await guest.call<MissionListDto>("GET", "/api/me/missions");
    expect(list.body.missions.map((mission) => mission.game.id)).toEqual(["sample:1"]);
    expect(await api.db.select().from(users).where(eq(users.id, guest.id))).toEqual([]);
  });

  it("says so when a code couldn't be sent", async () => {
    api.mailer.failing = true;
    try {
      const failed = await sendCode(api.newBrowser(), "unlucky@example.com");
      expect(failed.status).toBe(503);
      expect(failed.body.code).toBe("CODE_NOT_SENT");
    } finally {
      api.mailer.failing = false;
    }
    expect((await sendCode(api.newBrowser(), "unlucky@example.com")).status).toBe(200);
  });

  it("stops taking a code after five wrong tries", async () => {
    const browser = api.newBrowser();
    await sendCode(browser, "tries@example.com");
    const code = api.mailer.lastCode("tries@example.com");
    const wrong = code === "000000" ? "111111" : "000000";

    for (let attempt = 0; attempt < 5; attempt++) {
      const refused = await browser.call<{ code: string }>("POST", "/api/auth/sign-in/email-otp", {
        email: "tries@example.com",
        otp: wrong,
      });
      expect(refused.status).toBeGreaterThanOrEqual(400);
    }
    const late = await browser.call<{ code: string }>("POST", "/api/auth/sign-in/email-otp", {
      email: "tries@example.com",
      otp: code,
    });
    expect(late.status).not.toBe(200);
    expect(await userCount("tries@example.com")).toBe(0);
  });

  it("limits the codes one address gets in an hour", async () => {
    const browser = api.newBrowser();
    for (let sent = 0; sent < CODES_PER_ADDRESS_PER_HOUR; sent++) {
      expect((await sendCode(browser, "flood@example.com")).status).toBe(200);
    }
    const refused = await sendCode(browser, "flood@example.com");
    expect(refused.status).toBe(429);
    expect(refused.body.code).toBe("TOO_MANY_CODES");
    expect(api.mailer.to("flood@example.com")).toHaveLength(CODES_PER_ADDRESS_PER_HOUR);
    // The last code sent still works.
    const last = await browser.call("POST", "/api/auth/sign-in/email-otp", {
      email: "flood@example.com",
      otp: api.mailer.lastCode("flood@example.com"),
      name: "Flood",
    });
    expect(last.status).toBe(200);

    // An hour on, it can have more.
    await api.db
      .update(rateLimits)
      .set({ lastRequest: Date.now() - 61 * 60 * 1000 })
      .where(like(rateLimits.key, "email-code:%"));
    expect((await sendCode(browser, "flood@example.com")).status).toBe(200);
  });

  it("names a new account from the Sign in tab once the code is in", async () => {
    const browser = api.newBrowser();
    const signedIn = await api.signInWithCode(browser, "nameless@example.com");
    expect(signedIn.status).toBe(200);
    const user = await sessionOf(browser);
    // The app asks for a name next. Until then, greetings use the handle it was given.
    expect(user?.name).toBe("");
    expect(user?.username).toMatch(/^player_\d+$/);
    const profile = await browser.call<ProfileDto>("GET", "/api/me");
    expect(profile.body.callsign).toBe(user?.displayUsername);

    const named = await browser.call("POST", "/api/auth/update-user", { name: "Katherine" });
    expect(named.status).toBe(200);
    const renamed = await browser.call<ProfileDto>("GET", "/api/me");
    expect(renamed.body.callsign).toBe("Katherine");
  });

  it("checks names and handles before the code is used", async () => {
    const browser = api.newBrowser();
    await sendCode(browser, "rules@example.com");
    const otp = api.mailer.lastCode("rules@example.com");

    const badHandle = await browser.call<{ code: string }>("POST", "/api/auth/sign-in/email-otp", {
      email: "rules@example.com",
      otp,
      name: "Rules",
      username: "no spaces",
    });
    expect(badHandle.status).toBe(400);
    expect(badHandle.body.code).toBe("INVALID_HANDLE");

    const badName = await browser.call<{ code: string }>("POST", "/api/auth/sign-in/email-otp", {
      email: "rules@example.com",
      otp,
      name: "\u202Esdrawkcab",
      username: "Rules",
    });
    expect(badName.status).toBe(400);
    expect(badName.body.code).toBe("INVALID_NAME");

    // The same code still works once they're fixed.
    const fixed = await browser.call("POST", "/api/auth/sign-in/email-otp", {
      email: "rules@example.com",
      otp,
      name: "Rules",
      username: "Rules",
      displayUsername: "Rules",
    });
    expect(fixed.status).toBe(200);
  });

  it("gives an account another handle when the one asked for was taken meanwhile", async () => {
    await api.signInWithCode(api.newBrowser(), "first-linus@example.com", {
      name: "Linus",
      username: "Linus",
    });
    const browser = api.newBrowser();
    const signedIn = await api.signInWithCode(browser, "second-linus@example.com", {
      name: "Linus Torvalds",
      username: "Linus",
    });
    expect(signedIn.status).toBe(200);
    const user = await sessionOf(browser);
    expect(user?.username).not.toBe("linus");
    expect(user?.displayUsername).toBe("Linus_Torvalds");
  });

  it("lets players change their name and handle, but not to a taken handle", async () => {
    const browser = api.newBrowser();
    await api.signInWithCode(browser, "margaret@example.com", { name: "Margaret" });
    const other = api.newBrowser();
    await api.signInWithCode(other, "katie@example.com", { name: "Katie", username: "Katie" });

    const changed = await browser.call("POST", "/api/auth/update-user", {
      name: "Margaret H",
      username: "Apollo_11",
      displayUsername: "Apollo_11",
    });
    expect(changed.status).toBe(200);
    expect(await sessionOf(browser)).toMatchObject({
      name: "Margaret H",
      username: "apollo_11",
      displayUsername: "Apollo_11",
    });

    const taken = await browser.call<{ code: string }>("POST", "/api/auth/update-user", {
      username: "KATIE",
    });
    expect(taken.status).toBe(400);
    expect(taken.body.code).toBe("USERNAME_IS_ALREADY_TAKEN");

    const reserved = await browser.call<{ code: string }>("POST", "/api/auth/update-user", {
      username: "Admin",
    });
    expect(reserved.status).toBe(400);
    expect(reserved.body.code).toBe("INVALID_HANDLE");

    const blank = await browser.call<{ code: string }>("POST", "/api/auth/update-user", {
      name: "   ",
    });
    expect(blank.status).toBe(400);
    expect(blank.body.code).toBe("INVALID_NAME");

    const available = await browser.call<{ available: boolean }>(
      "POST",
      "/api/auth/is-username-available",
      { username: "Katie" },
    );
    expect(available.body.available).toBe(false);
  });

  it("gives accounts from before handles one when they're next used", async () => {
    const browser = api.newBrowser();
    const signedIn = await api.signInWithCode(browser, "older@example.com", {
      name: "Old Timer",
    });
    await api.db
      .update(users)
      .set({ username: null, displayUsername: null })
      .where(eq(users.id, signedIn.body.user.id));

    expect((await browser.call("GET", "/api/me")).status).toBe(200);
    expect(await sessionOf(browser)).toMatchObject({
      username: "old_timer",
      displayUsername: "Old_Timer",
    });
  });

  it("doesn't offer the username plugin's password sign-in", async () => {
    const response = await api.anonymous("POST", "/api/auth/sign-in/username", {
      username: "ada_l",
      password: "anything-at-all",
    });
    expect(response.status).toBe(404);
  });

  it("sends confirmation codes only to the signed-in account's own address", async () => {
    const signedOut = await sendCode(api.newBrowser(), "grace@example.com", "email-verification");
    expect(signedOut.status).toBe(403);

    const browser = api.newBrowser();
    await api.signInWithCode(browser, "own@example.com", { name: "Own" });
    expect((await sendCode(browser, "own@example.com", "email-verification")).status).toBe(200);
    expect((await sendCode(browser, "grace@example.com", "email-verification")).status).toBe(403);

    // There are no passwords to reset.
    expect((await sendCode(browser, "own@example.com", "forget-password")).status).toBe(403);
  });

  it("changes an email address with a code to each, and tells the old one", async () => {
    const browser = api.newBrowser();
    await api.signInWithCode(browser, "old-address@example.com", { name: "Mover" });

    await sendCode(browser, "old-address@example.com", "email-verification");
    const requested = await browser.call("POST", "/api/auth/email-otp/request-email-change", {
      newEmail: "new-address@example.com",
      otp: api.mailer.lastCode("old-address@example.com"),
    });
    expect(requested.status).toBe(200);

    const changed = await browser.call("POST", "/api/auth/email-otp/change-email", {
      newEmail: "new-address@example.com",
      otp: api.mailer.lastCode("new-address@example.com"),
    });
    expect(changed.status).toBe(200);
    expect((await sessionOf(browser))?.email).toBe("new-address@example.com");

    const notice = api.mailer.to("old-address@example.com").at(-1);
    expect(notice?.subject).toBe("Your Mission Complete email address changed");
    expect(notice?.text).toContain(maskEmail("new-address@example.com"));
    expect(notice?.text).not.toContain("new-address@example.com");
  });

  it("asks an account made with a code for a fresh code before deleting it", async () => {
    const browser = api.newBrowser();
    const signedIn = await api.signInWithCode(browser, "leaving@example.com", { name: "Leaving" });
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await api.db
      .update(sessions)
      .set({ createdAt: twoDaysAgo })
      .where(eq(sessions.userId, signedIn.body.user.id));

    const refused = await browser.call<{ code: string }>("POST", "/api/auth/delete-user", {});
    expect(refused.body.code).toBe("SESSION_EXPIRED");

    await api.signInWithCode(browser, "leaving@example.com");
    expect((await browser.call("POST", "/api/auth/delete-user", {})).status).toBe(200);
    expect(await userCount("leaving@example.com")).toBe(0);
  });
});

describe("the bot check", () => {
  let guarded: TestApi;

  beforeAll(async () => {
    guarded = await createTestApi({ turnstileSecretKey: "a-turnstile-secret" });
  });

  afterAll(async () => {
    await guarded.close();
  });

  /** Fakes Cloudflare's answer to whether a browser passed the check. */
  function turnstileSays(success: boolean) {
    return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://challenges.cloudflare.com/turnstile/v0/siteverify")) {
        return Promise.resolve(
          new Response(JSON.stringify({ success, "error-codes": [] }), {
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected request to ${url}`));
    });
  }

  it("is needed before a code is sent, when there's a key for it", async () => {
    const health = await guarded.anonymous<HealthDto>("GET", "/api/health");
    expect(health.body.turnstileSiteKey).toBe("a-turnstile-site-key");

    const browser = guarded.newBrowser();
    const unchecked = await sendCode(browser, "bots@example.com");
    expect(unchecked.status).toBe(400);

    turnstileSays(false);
    const failed = await sendCode(withToken(), "bots@example.com");
    expect(failed.status).toBe(403);
    expect(guarded.mailer.to("bots@example.com")).toEqual([]);
  });

  it("lets a code through once the browser passed", async () => {
    turnstileSays(true);
    expect((await sendCode(withToken(), "passed@example.com")).status).toBe(200);
    expect(guarded.mailer.to("passed@example.com")).toHaveLength(1);
  });

  /** A browser whose requests carry the token Turnstile's widget gave it. */
  const withToken = () => guarded.newBrowser({ "x-captcha-response": "a-token" });
});

describe("handles made from names", () => {
  it("keep letters and numbers, drop accents and join words with underscores", () => {
    expect(handleBase("Ada Lovelace")).toBe("Ada_Lovelace");
    expect(handleBase("  José   María ")).toBe("Jose_Maria");
    expect(handleBase("x")).toBe("Player");
    expect(handleBase("李小龍")).toBe("Player");
    expect(handleBase("admin")).toBe("Player");
    expect(handleBase("A very long name indeed, really")).toBe("A_very_long_name_ind");
    expect(handleBase("A very long name indeed, really", 13)).toBe("A_very_long_n");
  });

  it("get a number when the name is taken", async () => {
    const taken = new Set(["ada", "ada_42"]);
    const isFree = (handle: string) => Promise.resolve(!taken.has(handle.toLowerCase()));
    expect(await freeHandle("Grace", isFree)).toBe("Grace");
    const numbers = [0.42, 0.07];
    const handle = await freeHandle("Ada", isFree, () => numbers.shift() ?? 0.5);
    expect(handle).toBe("Ada_07");
  });

  it("never give the bare fallback, so accounts without a name get a number", async () => {
    const isFree = () => Promise.resolve(true);
    expect(await freeHandle("", isFree, () => 0.42)).toBe("Player_42");
    expect(await freeHandle("admin", isFree, () => 0.07)).toBe("Player_07");
  });
});

describe("emails", () => {
  it("put the code in the subject, the text and the HTML", () => {
    const email = codeEmail({
      to: "a@example.com",
      code: "123456",
      purpose: "sign-in",
      site: SITE,
    });
    expect(email.subject).toBe("123456 is your Mission Complete code");
    expect(email.text).toContain("123456");
    expect(email.html).toContain("123456");
    expect(email.text).toContain("10 minutes");
  });

  it("hide most of an address, and escape what they show", () => {
    expect(maskEmail("margaret@example.com")).toBe("ma•••@example.com");
    expect(maskEmail("al@example.com")).toBe("a•••@example.com");
    const email = emailChangedEmail({
      to: "a@example.com",
      newEmail: "<b>@example.com",
      site: SITE,
    });
    expect(email.html).not.toContain("<b>@");
    expect(email.html).toContain("&lt;•••@example.com");
  });
});
