import { createBrowserClient } from "@supabase/ssr";
import { supabasePublicEnv } from "./env";

/** Supabase client for client components. Only the anon key, never a secret. */
export function createSupabaseBrowserClient() {
  const { url, anonKey } = supabasePublicEnv();
  return createBrowserClient(url, anonKey);
}
