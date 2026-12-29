import { requireEnv } from "@/lib/env";

/**
 * The two Supabase values the browser is allowed to see. Read at the point of
 * use, never at import time, so the app still builds with an empty environment
 * and a misconfigured deploy says which variable is missing instead of throwing
 * somewhere unhelpful.
 */

export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export function supabasePublicEnv(): SupabasePublicEnv {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  };
}

export const SUPABASE_ENV_VARIABLES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;
