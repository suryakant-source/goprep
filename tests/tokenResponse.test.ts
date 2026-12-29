import { describe, expect, it } from "vitest";
import { OUT_OF_STEP_MESSAGE, readTokenResponse, TokenResponseError } from "@/lib/realtime/tokenResponse";

const valid = {
  callId: "call-1",
  clientSecret: "auth_tokens/abc",
  interactionId: "int-1",
  model: "gemini-live-1",
  minutes: 4,
};

describe("reading the token response", () => {
  it("accepts a complete response", () => {
    expect(readTokenResponse(valid)).toEqual(valid);
  });

  it("refuses a response with no interactionId instead of posting undefined into an SDP call", () => {
    const { interactionId: _dropped, ...withoutInteraction } = valid;
    expect(() => readTokenResponse(withoutInteraction)).toThrow(TokenResponseError);
    expect(() => readTokenResponse(withoutInteraction)).toThrow(OUT_OF_STEP_MESSAGE);
  });

  it("refuses a response with no call id or no secret", () => {
    expect(() => readTokenResponse({ ...valid, callId: "" })).toThrow(OUT_OF_STEP_MESSAGE);
    expect(() => readTokenResponse({ ...valid, clientSecret: undefined })).toThrow(OUT_OF_STEP_MESSAGE);
  });

  it("refuses a non-object", () => {
    expect(() => readTokenResponse(null)).toThrow(OUT_OF_STEP_MESSAGE);
    expect(() => readTokenResponse("nope")).toThrow(OUT_OF_STEP_MESSAGE);
  });

  it("tells the user to reload rather than blaming the microphone", () => {
    expect(OUT_OF_STEP_MESSAGE).toContain("Reload the page");
  });
});
