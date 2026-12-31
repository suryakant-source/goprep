import { afterEach, describe, expect, it } from "vitest";
import { MissingEnvError } from "@/lib/env";
import { supabasePublicEnv, SUPABASE_ENV_VARIABLES } from "@/lib/supabase/env";
import {
  DEFAULT_AFTER_SIGN_IN,
  isPublicPath,
  safeRedirectPath,
} from "@/lib/supabase/paths";

describe("isPublicPath", () => {
  it("lets the login page and the auth callback through", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/login/")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
  });

  it("lets a stranger see the landing page and the free game", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/play")).toBe(true);
  });

  it("requires a session for the app's own pages", () => {
    expect(isPublicPath("/scenes")).toBe(false);
    expect(isPublicPath("/calls")).toBe(false);
    expect(isPublicPath("/call/office_daily_standup")).toBe(false);
  });

  it("does not send Next's own assets through the auth gate", () => {
    expect(isPublicPath("/_next/static/chunk.js")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);
  });

  it("treats a lookalike path as private", () => {
    expect(isPublicPath("/login-help")).toBe(false);
    expect(isPublicPath("/auth/callback-fake")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("keeps a path on this site", () => {
    expect(safeRedirectPath("/scenes")).toBe("/scenes");
    expect(safeRedirectPath("/call/interview_hr_round?style=strict")).toBe(
      "/call/interview_hr_round?style=strict",
    );
  });

  it("falls back to the scenes list when there is nothing to go to", () => {
    expect(safeRedirectPath(null)).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath(undefined)).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath("")).toBe(DEFAULT_AFTER_SIGN_IN);
  });

  it("refuses to become an open redirect", () => {
    expect(safeRedirectPath("//evil.example")).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath("https://evil.example")).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath("http://evil.example/x")).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath("/\\evil.example")).toBe(DEFAULT_AFTER_SIGN_IN);
  });
});

describe("supabasePublicEnv", () => {
  const touched: string[] = [];
  function setEnv(name: string, value: string | undefined) {
    touched.push(name);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  afterEach(() => {
    for (const name of touched.splice(0)) delete process.env[name];
  });

  it("names both variables it needs", () => {
    expect(SUPABASE_ENV_VARIABLES).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
  });

  it("returns the configured values", () => {
    setEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    expect(supabasePublicEnv()).toEqual({
      url: "https://example.supabase.co",
      anonKey: "anon-key",
    });
  });

  it("throws MissingEnvError naming the missing variable rather than falling back", () => {
    setEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    expect(() => supabasePublicEnv()).toThrow(MissingEnvError);
    expect(() => supabasePublicEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("does not throw at import time, only when read", () => {
    setEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
    expect(typeof supabasePublicEnv).toBe("function");
    expect(() => supabasePublicEnv()).toThrow(MissingEnvError);
  });
});
