/**
 * The Phase 2 flag (plan 19).
 *
 * `PHASE2_USERS` decides who sees the new screens while they are being built:
 *
 * - `off` (or empty, or missing) - nobody. Stage 0's repairs are not behind it.
 * - `all` - everybody, which is launch, and is never set before gate G4.
 * - a comma-separated list of email addresses - the team's own accounts.
 *
 * Kept as a pure parser plus a thin env read, so the parsing is a unit test and a
 * typo in a variable cannot quietly open the product to everyone.
 */

export type Phase2Users = { mode: "off" } | { mode: "all" } | { mode: "list"; emails: string[] };

export const PHASE2_USERS_VARIABLE = "PHASE2_USERS";

export function parsePhase2Users(raw: string | undefined): Phase2Users {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "" || value === "off" || value === "false" || value === "0") return { mode: "off" };
  if (value === "all" || value === "true" || value === "1") return { mode: "all" };

  const emails = value
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.includes("@"));

  // A list with nothing usable in it is off, not all: a typo must close the door.
  if (emails.length === 0) return { mode: "off" };
  return { mode: "list", emails };
}

export function readPhase2Users(): Phase2Users {
  return parsePhase2Users(process.env[PHASE2_USERS_VARIABLE]);
}

/** Whether this signed-in address may see Phase 2 screens. */
export function phase2Allowed(users: Phase2Users, email: string | null | undefined): boolean {
  if (users.mode === "all") return true;
  if (users.mode === "off") return false;
  if (!email) return false;
  return users.emails.includes(email.trim().toLowerCase());
}
