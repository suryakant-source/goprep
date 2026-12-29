import { afterEach, describe, expect, it } from "vitest";
import { MissingEnvError, optionalEnv, requireEnv } from "@/lib/env";
import { supabasePublicEnv } from "@/lib/supabase/env";

const touched: string[] = [];

function setEnv(name: string, value: string | undefined) {
  touched.push(name);
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

afterEach(() => {
  for (const name of touched.splice(0)) delete process.env[name];
});

describe("requireEnv", () => {
  it("returns a set value, trimmed", () => {
    setEnv("TEST_KEY", "  secret-value  ");
    expect(requireEnv("TEST_KEY")).toBe("secret-value");
  });

  it("throws MissingEnvError naming the variable when it is unset", () => {
    setEnv("TEST_MISSING_KEY", undefined);
    expect(() => requireEnv("TEST_MISSING_KEY")).toThrow(MissingEnvError);
    expect(() => requireEnv("TEST_MISSING_KEY")).toThrow(/TEST_MISSING_KEY/);
  });

  it("treats a blank value as missing", () => {
    setEnv("TEST_BLANK_KEY", "   ");
    expect(() => requireEnv("TEST_BLANK_KEY")).toThrow(MissingEnvError);
  });

  it("does not throw at import time, only when read", () => {
    setEnv("TEST_LATE_KEY", undefined);
    expect(typeof requireEnv).toBe("function");
    expect(() => requireEnv("TEST_LATE_KEY")).toThrow();
  });
});

describe("optionalEnv", () => {
  it("returns the value when set", () => {
    setEnv("TEST_OPTIONAL", "custom");
    expect(optionalEnv("TEST_OPTIONAL", "fallback")).toBe("custom");
  });

  it("returns the fallback when unset or blank", () => {
    setEnv("TEST_OPTIONAL", undefined);
    expect(optionalEnv("TEST_OPTIONAL", "fallback")).toBe("fallback");
    setEnv("TEST_OPTIONAL", "");
    expect(optionalEnv("TEST_OPTIONAL", "fallback")).toBe("fallback");
  });
});

describe("supabasePublicEnv", () => {
  it("names the exact variable when one is missing", () => {
    setEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
    expect(() => supabasePublicEnv()).toThrow(MissingEnvError);
    expect(() => supabasePublicEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it("returns both values, trimmed", () => {
    setEnv("NEXT_PUBLIC_SUPABASE_URL", " https://example.supabase.co ");
    setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", " anon ");
    expect(supabasePublicEnv()).toEqual({
      url: "https://example.supabase.co",
      anonKey: "anon",
    });
  });
});
