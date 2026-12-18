import { describe, expect, it } from "vitest";
import {
  displayNameProblem,
  handleFromName,
  handleProblem,
  tidyDisplayName,
} from "../src/accounts";

describe("handles", () => {
  it("take 3 to 20 letters, numbers and underscores", () => {
    expect(handleProblem("Ada_L")).toBeNull();
    expect(handleProblem("abc")).toBeNull();
    expect(handleProblem("a".repeat(20))).toBeNull();
    expect(handleProblem("ab")).toBe("Use at least 3 characters.");
    expect(handleProblem("a".repeat(21))).toBe("Use 20 characters or fewer.");
    expect(handleProblem("ada.l")).toBe("Use only letters, numbers and underscores.");
    expect(handleProblem("ada l")).toBe("Use only letters, numbers and underscores.");
  });

  it("leave out names that would look official, whatever their capitals", () => {
    expect(handleProblem("Admin")).toBe("That handle is reserved.");
    expect(handleProblem("MissionComplete")).toBe("That handle is reserved.");
    expect(handleProblem("settings")).toBe("That handle is reserved.");
    expect(handleProblem("Player")).toBe("That handle is reserved.");
  });

  it("can be made from a name", () => {
    expect(handleFromName("Ada Lovelace")).toBe("Ada_Lovelace");
    expect(handleFromName("  Jos\u00e9   Mar\u00eda ")).toBe("Jose_Maria");
    expect(handleFromName("A very long name indeed, really")).toBe("A_very_long_name_ind");
    expect(handleFromName("A very long name indeed", 13)).toBe("A_very_long_n");
  });

  it("can't be made from every name", () => {
    expect(handleFromName("")).toBe("");
    expect(handleFromName("Al")).toBe("");
    expect(handleFromName("\u674e\u5c0f\u9f8d")).toBe("");
    expect(handleFromName("Admin")).toBe("");
  });
});

describe("display names", () => {
  it("are tidied of extra spaces", () => {
    expect(tidyDisplayName("  Ada   Lovelace ")).toBe("Ada Lovelace");
  });

  it("need something to show, and nothing that hides or reverses text", () => {
    expect(displayNameProblem("Ada")).toBeNull();
    expect(displayNameProblem("Jos\u00e9")).toBeNull();
    expect(displayNameProblem("   ")).toBe("Enter a name.");
    expect(displayNameProblem("a".repeat(41))).not.toBeNull();
    expect(displayNameProblem("\u202Esdrawkcab")).not.toBeNull();
    expect(displayNameProblem("Ada\u0000")).not.toBeNull();
  });
});
