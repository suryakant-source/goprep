import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env";
import { supabasePublicEnv } from "./env";

/**
 * The service-role client. It bypasses row-level security, so it is used only for
 * the server-side writes the policies forbid to users: creating a call row,
 * updating it when the call ends, and saving the report.
 *
 * Never import this from a client component, and never return its results to the
 * browser without narrowing them.
 */
export function createSupabaseAdminClient() {
  const { url } = supabasePublicEnv();
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
