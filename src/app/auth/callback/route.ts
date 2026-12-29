import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/supabase/paths";

/**
 * Supabase sends the browser here with a code; exchange it for a session.
 *
 * No `runtime = "edge"` export. It was there for the Cloudflare Pages fallback,
 * which required the Edge Runtime on every non-static route; under the OpenNext
 * Workers build it makes the route fail to load its page components, and the
 * browser gets a bare "Internal Server Error" with nothing to act on. DEPLOY.md
 * says this and it was still in the file - it cost a failed sign-in to find.
 */

/** Supabase reports a failed upstream exchange as query parameters, not a code. */
const OAUTH_ERRORS: Record<string, string> = {
  server_error: "Google sign-in did not complete. Try again.",
  access_denied: "Google sign-in was cancelled.",
  unauthorized_client: "This sign-in is not allowed for this app.",
};

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"));

  // Supabase sends ?error=...&error_code=...&error_description=... when it could
  // not complete the exchange. Redirect with a sentence rather than 500.
  const upstreamError = searchParams.get("error");
  if (upstreamError) {
    const code = searchParams.get("error_code") ?? upstreamError;
    const reason = OAUTH_ERRORS[code] ?? OAUTH_ERRORS[upstreamError] ?? "Google sign-in did not complete. Try again.";
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Sign-in did not complete. Try again.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Sign-in did not complete. Try again.")}`,
    );
  }

  return NextResponse.redirect(`${origin}${next}`);
}
