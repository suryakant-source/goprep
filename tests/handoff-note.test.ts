import { describe, expect, it } from "vitest";
import {
  CLOCK_SLACK_SECONDS,
  MAX_LIFETIME_SECONDS,
  matchUser,
  verifyHandoffNote,
  type HandoffNote,
} from "@/lib/handoff/note";

const SECRET = "0123456789abcdef0123456789abcdef";
const STATE = "state-from-the-cookie";
const NOW = 1_767_950_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(payload: Record<string, unknown>, options: { secret?: string; alg?: string } = {}): Promise<string> {
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: options.alg ?? "HS256", typ: "JWT" })));
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(options.secret ?? SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${toBase64Url(new Uint8Array(signature))}`;
}

function note(overrides: Partial<HandoffNote> = {}): Record<string, unknown> {
  return {
    iss: "careermonke",
    aud: "speak",
    iat: NOW,
    exp: NOW + 60,
    jti: "6f1d3f2e-0000-4000-8000-000000000001",
    state: STATE,
    sub: "cm-user-1",
    email: "suryakant@example.com",
    email_verified: true,
    name: "Suryakant",
    plan: "monthly",
    starts_at: "2027-01-08T05:30:00Z",
    ends_at: "2027-02-07T05:30:00Z",
    ...overrides,
  };
}

const verify = (token: string) => verifyHandoffNote(token, { secret: SECRET, state: STATE, nowSeconds: NOW });

describe("a good note", () => {
  it("is accepted and handed back", async () => {
    const result = await verify(await sign(note()));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.note.sub).toBe("cm-user-1");
      expect(result.note.plan).toBe("monthly");
      expect(result.note.jti).toBe("6f1d3f2e-0000-4000-8000-000000000001");
    }
  });

  it("is accepted when the person has no plan, with the plan fields left out", async () => {
    const bare = note();
    delete bare.plan;
    delete bare.starts_at;
    delete bare.ends_at;
    const result = await verify(await sign(bare));
    expect(result.ok).toBe(true);
  });
});

describe("the refusals (11.2)", () => {
  it("refuses anything that is not three parts", async () => {
    expect(await verify("not-a-jwt")).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuses an algorithm that is not exactly HS256", async () => {
    expect(await verify(await sign(note(), { alg: "none" }))).toEqual({ ok: false, reason: "bad_algorithm" });
    expect(await verify(await sign(note(), { alg: "HS512" }))).toEqual({ ok: false, reason: "bad_algorithm" });
  });

  it("refuses a note signed with the wrong key", async () => {
    const token = await sign(note(), { secret: "ffffffffffffffffffffffffffffffff" });
    expect(await verify(token)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuses a note whose body was changed after signing", async () => {
    const token = await sign(note());
    const [header, , signature] = token.split(".");
    const tampered = toBase64Url(new TextEncoder().encode(JSON.stringify(note({ sub: "someone-else" }))));
    expect(await verify(`${header}.${tampered}.${signature}`)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuses another issuer or another audience", async () => {
    expect(await verify(await sign(note({ iss: "somebody" })))).toEqual({ ok: false, reason: "bad_issuer" });
    expect(await verify(await sign(note({ aud: "something-else" })))).toEqual({ ok: false, reason: "bad_audience" });
  });

  it("refuses a note that has expired, and one that expires exactly now", async () => {
    expect(await verify(await sign(note({ iat: NOW - 120, exp: NOW - 1 })))).toEqual({ ok: false, reason: "expired" });
    expect(await verify(await sign(note({ iat: NOW - 60, exp: NOW })))).toEqual({ ok: false, reason: "expired" });
  });

  it("refuses a lifetime longer than a minute plus the slack", async () => {
    const tooLong = NOW + MAX_LIFETIME_SECONDS + CLOCK_SLACK_SECONDS + 1;
    expect(await verify(await sign(note({ exp: tooLong })))).toEqual({ ok: false, reason: "lifetime_too_long" });
  });

  it("allows the slack at its edge", async () => {
    const edge = NOW + MAX_LIFETIME_SECONDS + CLOCK_SLACK_SECONDS;
    expect((await verify(await sign(note({ exp: edge })))).ok).toBe(true);
  });

  it("refuses a state that is not the cookie's", async () => {
    expect(await verify(await sign(note({ state: "a-different-state" })))).toEqual({
      ok: false,
      reason: "state_mismatch",
    });
  });

  it("refuses an email that CareerMonke has not verified", async () => {
    expect(await verify(await sign(note({ email_verified: false })))).toEqual({ ok: false, reason: "not_verified" });
  });

  it("refuses a signed note that is missing a field it must have", async () => {
    const broken = note();
    delete broken.jti;
    expect(await verify(await sign(broken))).toEqual({ ok: false, reason: "incomplete" });
  });
});

describe("finding the user (11.2)", () => {
  it("uses the linked CareerMonke id first, and does not touch the email", () => {
    expect(matchUser({ sub: "cm-1", email: "new@example.com" }, { linkedUserId: "user-9", emailUserId: "user-7" })).toEqual({
      kind: "linked",
      userId: "user-9",
    });
  });

  it("links a Speak user with the same verified email next", () => {
    expect(matchUser({ sub: "cm-1", email: "a@b.c" }, { emailUserId: "user-7" })).toEqual({
      kind: "email",
      userId: "user-7",
    });
  });

  it("creates one when there is neither", () => {
    expect(matchUser({ sub: "cm-1", email: "a@b.c" }, {})).toEqual({ kind: "new" });
  });
});
