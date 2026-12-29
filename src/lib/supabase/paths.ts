/**
 * Which routes may be visited without a session, and where a signed-in user may
 * be sent afterwards. Both are pure so the auth gate's decisions are tested
 * rather than only observed in a browser.
 */

export const LOGIN_PATH = "/login";
export const AUTH_CALLBACK_PATH = "/auth/callback";
export const DEFAULT_AFTER_SIGN_IN = "/scenes";

/** /login and the auth callback, plus Next's own asset paths. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === LOGIN_PATH || pathname.startsWith(`${LOGIN_PATH}/`)) return true;
  if (pathname === AUTH_CALLBACK_PATH || pathname.startsWith(`${AUTH_CALLBACK_PATH}/`)) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (pathname === "/favicon.ico" || pathname === "/robots.txt") return true;
  return false;
}

/**
 * Where to send the browser after sign-in. Only a path on this site is allowed:
 * a value like `//evil.example` or `https://evil.example` would turn the
 * callback into an open redirect, so anything that is not a single-slash path
 * falls back to the scenes list.
 */
export function safeRedirectPath(candidate: string | null | undefined): string {
  if (!candidate) return DEFAULT_AFTER_SIGN_IN;
  if (!candidate.startsWith("/")) return DEFAULT_AFTER_SIGN_IN;
  if (candidate.startsWith("//")) return DEFAULT_AFTER_SIGN_IN;
  if (candidate.includes("\\")) return DEFAULT_AFTER_SIGN_IN;
  return candidate;
}
