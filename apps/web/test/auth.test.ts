import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../src/lib/api";
import { orThrow, signInErrorMessage } from "../src/lib/auth";

describe("orThrow", () => {
  it("gives back the data", async () => {
    await expect(orThrow(Promise.resolve({ data: { ok: true }, error: null }))).resolves.toEqual({
      ok: true,
    });
  });

  it("throws errors like the rest of the app's requests", async () => {
    const failed = orThrow(
      Promise.resolve({
        data: null,
        error: { status: 400, code: "SESSION_EXPIRED", message: "Session expired." },
      }),
    );
    await expect(failed).rejects.toBeInstanceOf(ApiRequestError);
    await expect(failed).rejects.toMatchObject({
      status: 400,
      code: "SESSION_EXPIRED",
      message: "Session expired.",
    });
  });

  it("has a message for errors without one", async () => {
    const failed = orThrow(Promise.resolve({ data: null, error: { status: 500 } }));
    await expect(failed).rejects.toMatchObject({ code: "auth", message: /try again/i });
  });
});

describe("signInErrorMessage", () => {
  it("explains the errors players can fix", () => {
    expect(signInErrorMessage("access_denied")).toBe("Sign-in was cancelled.");
    expect(signInErrorMessage("account_not_linked")).toMatch(/another way/);
    expect(signInErrorMessage("email_not_found")).toMatch(/email address/);
  });

  it("asks for another try otherwise", () => {
    expect(signInErrorMessage("state_mismatch")).toBe("Sign-in didn't finish. Try again.");
  });
});
