/**
 * The note CareerMonke signs, and everything Speak must check before it believes it
 * (plan 11.2).
 *
 * "The note is a JWT signed with HS256 and CM_HANDOFF_SECRET ... The callback refuses
 * unless all of these hold: the algorithm is exactly HS256; the signature matches
 * (use crypto.subtle.verify); iss and aud match; exp is in the future and at most 60
 * seconds after iat, with 30 seconds of clock slack; state equals the cookie; jti
 * inserts into handoff_tokens (a second use fails); email_verified is true."
 *
 * Every refusal returns a short reason, so the callback can log which check failed
 * without logging the token. The `jti` single use is the one check that needs the
 * database, so it is left to the caller with the note's `jti` handed back.
 */

export interface HandoffNote {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
  state: string;
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  plan?: "weekly" | "monthly" | "quarterly" | "pilot";
  starts_at?: string;
  ends_at?: string;
}

export type HandoffRefusal =
  | "malformed"
  | "bad_algorithm"
  | "bad_signature"
  | "bad_issuer"
  | "bad_audience"
  | "expired"
  | "lifetime_too_long"
  | "state_mismatch"
  | "not_verified"
  | "incomplete";

export type HandoffResult = { ok: true; note: HandoffNote } | { ok: false; reason: HandoffRefusal };

export const HANDOFF_ISSUER = "careermonke";
export const HANDOFF_AUDIENCE = "speak";
/** "at most 60 seconds after iat". */
export const MAX_LIFETIME_SECONDS = 60;
/** "with 30 seconds of clock slack". */
export const CLOCK_SLACK_SECONDS = 30;

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function decodeJson(segment: string): unknown {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(segment)));
}

function isNote(value: unknown): value is HandoffNote {
  if (typeof value !== "object" || value === null) return false;
  const note = value as Record<string, unknown>;
  return (
    typeof note.iss === "string" &&
    typeof note.aud === "string" &&
    typeof note.iat === "number" &&
    typeof note.exp === "number" &&
    typeof note.jti === "string" &&
    typeof note.state === "string" &&
    typeof note.sub === "string" &&
    typeof note.email === "string" &&
    typeof note.email_verified === "boolean"
  );
}

export interface VerifyOptions {
  /** CM_HANDOFF_SECRET: 32 random bytes, the same in both places, never in a repo. */
  secret: string;
  /** The state from the cookie this browser set at /auth/careermonke/start. */
  state: string;
  /** Now, in seconds. Passed in so a test can stand at any moment. */
  nowSeconds: number;
}

/**
 * Check a note. Order matters only for the reason that comes back: the signature is
 * checked before anything inside the note is trusted, so a forged note cannot even
 * claim to be expired.
 */
export async function verifyHandoffNote(token: string, options: VerifyOptions): Promise<HandoffResult> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  const [headerPart, payloadPart, signaturePart] = parts;

  let header: unknown;
  let payload: unknown;
  try {
    header = decodeJson(headerPart);
    payload = decodeJson(payloadPart);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  const alg = (header as { alg?: unknown })?.alg;
  if (alg !== "HS256") return { ok: false, reason: "bad_algorithm" };

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(options.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    base64UrlToBytes(signaturePart),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`),
  );
  if (!valid) return { ok: false, reason: "bad_signature" };

  if (!isNote(payload)) return { ok: false, reason: "incomplete" };
  const note = payload;

  if (note.iss !== HANDOFF_ISSUER) return { ok: false, reason: "bad_issuer" };
  if (note.aud !== HANDOFF_AUDIENCE) return { ok: false, reason: "bad_audience" };
  if (note.exp <= options.nowSeconds) return { ok: false, reason: "expired" };
  if (note.exp - note.iat > MAX_LIFETIME_SECONDS + CLOCK_SLACK_SECONDS) {
    return { ok: false, reason: "lifetime_too_long" };
  }
  if (note.state !== options.state) return { ok: false, reason: "state_mismatch" };
  if (note.email_verified !== true) return { ok: false, reason: "not_verified" };

  return { ok: true, note };
}

/**
 * Which Speak user this note belongs to (11.2): the linked CareerMonke id first, then
 * a verified email, then a new user. Pure decision, so the three cases are a test
 * rather than a paragraph in a route.
 */
export type UserMatch =
  | { kind: "linked"; userId: string }
  | { kind: "email"; userId: string }
  | { kind: "new" };

export function matchUser(note: Pick<HandoffNote, "sub" | "email">, found: { linkedUserId?: string | null; emailUserId?: string | null }): UserMatch {
  if (found.linkedUserId) return { kind: "linked", userId: found.linkedUserId };
  if (found.emailUserId) return { kind: "email", userId: found.emailUserId };
  void note;
  return { kind: "new" };
}
