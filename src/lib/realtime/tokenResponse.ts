import type { TokenResponse } from "@/shared/types";

/**
 * Reading the token endpoint's response in the browser.
 *
 * The endpoint and the page can be out of step during a deploy - an old build
 * still open in a tab, or a rollback. A response without `interactionId` would
 * otherwise be posted into an SDP negotiation as `undefined` and produce a
 * session that never connects, which looks like a broken microphone. Fail with a
 * sentence that says what actually happened.
 */

export class TokenResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TokenResponseError";
  }
}

export const OUT_OF_STEP_MESSAGE =
  "This page is out of date. Reload the page and start the call again.";

export function readTokenResponse(payload: unknown): TokenResponse {
  if (typeof payload !== "object" || payload === null) {
    throw new TokenResponseError(OUT_OF_STEP_MESSAGE);
  }

  const body = payload as Partial<TokenResponse>;

  if (typeof body.callId !== "string" || body.callId.length === 0) {
    throw new TokenResponseError(OUT_OF_STEP_MESSAGE);
  }
  if (typeof body.clientSecret !== "string" || body.clientSecret.length === 0) {
    throw new TokenResponseError(OUT_OF_STEP_MESSAGE);
  }
  if (typeof body.interactionId !== "string" || body.interactionId.length === 0) {
    throw new TokenResponseError(OUT_OF_STEP_MESSAGE);
  }
  if (typeof body.minutes !== "number") {
    throw new TokenResponseError(OUT_OF_STEP_MESSAGE);
  }

  return {
    callId: body.callId,
    clientSecret: body.clientSecret,
    interactionId: body.interactionId,
    model: typeof body.model === "string" ? body.model : "",
    minutes: body.minutes,
  };
}
