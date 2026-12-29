import { MissingEnvError } from "@/lib/env";

/**
 * The two Supabase values the browser is allowed to see. Read at the point of
 * use, never at import time, so the app still builds with an empty environment
 * and a misconfigured deploy says which variable is missing instead of throwing
 * somewhere unhelpful.
 *
 * Read them as literal `process.env.NEXT_PUBLIC_...` expressions, never through a
 * variable: Next inlines these into the browser bundle at BUILD time by matching
 * the expression, so `process.env[name]` leaves the lookup in place, the browser
 * finds nothing, and the page dies with a missing-variable message even though the
 * value was set on the Worker. That is exactly what happened on the first deploy.
 */

export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export function supabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (url === undefined || url.trim() === "") {
    throw new MissingEnvError("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (anonKey === undefined || anonKey.trim() === "") {
    throw new MissingEnvError("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  return { url: url.trim(), anonKey: anonKey.trim() };
}

export const SUPABASE_ENV_VARIABLES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;
