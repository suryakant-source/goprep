/**
 * Which routes may be visited without a session, and where a signed-in user may
 * be sent afterwards. Both are pure so the auth gate's decisions are tested
 * rather than only observed in a browser.
 */

export const LOGIN_PATH = "/login";
/** The marketing page, and the free game on it. Both are for people with no account. */
export const LANDING_PATH = "/";
export const PLAY_PATH = "/play";
export const AUTH_CALLBACK_PATH = "/auth/callback";
export const DEFAULT_AFTER_SIGN_IN = "/scenes";

/**
 * /login, the auth callback, the landing page and the free game, plus Next's own
 * asset paths. The landing page is public because it is the only thing a stranger
 * can be shown; everything it links to still needs a session.
 */
export function isPublicPath(pathname: string): boolean {
  if (pathname === LANDING_PATH || pathname === PLAY_PATH) return true;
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
