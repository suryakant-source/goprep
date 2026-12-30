import { describe, expect, it } from "vitest";
import { parsePhase2Users, phase2Allowed } from "@/lib/flags";

describe("PHASE2_USERS", () => {
  it("is off when unset, empty or explicitly off", () => {
    for (const raw of [undefined, "", "  ", "off", "OFF", "false", "0"]) {
      expect(parsePhase2Users(raw)).toEqual({ mode: "off" });
    }
  });

  it("is all only when it says all", () => {
    for (const raw of ["all", "ALL", "true", "1"]) {
      expect(parsePhase2Users(raw)).toEqual({ mode: "all" });
    }
  });

  it("reads a list of addresses, ignoring case and spaces", () => {
    expect(parsePhase2Users(" A@Example.com, b@example.com ")).toEqual({
      mode: "list",
      emails: ["a@example.com", "b@example.com"],
    });
  });

  it("closes the door when a list has nothing usable in it", () => {
    expect(parsePhase2Users("suryakant, kiran")).toEqual({ mode: "off" });
  });

  it("lets in only the listed addresses", () => {
    const users = parsePhase2Users("a@example.com");
    expect(phase2Allowed(users, "a@example.com")).toBe(true);
    expect(phase2Allowed(users, "A@EXAMPLE.COM")).toBe(true);
    expect(phase2Allowed(users, "b@example.com")).toBe(false);
    expect(phase2Allowed(users, null)).toBe(false);
  });

  it("lets everyone in when it is all, and nobody when it is off", () => {
    expect(phase2Allowed({ mode: "all" }, null)).toBe(true);
    expect(phase2Allowed({ mode: "off" }, "a@example.com")).toBe(false);
  });
});
