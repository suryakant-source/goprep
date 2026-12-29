/**
 * The audio consent the user must actively accept before their first call.
 *
 * Drafted 2026-12-29 and NOT yet approved: it goes to the owner before it ships,
 * because it is a statement about how someone else's voice is used.
 *
 * It says the free-tier truth plainly, because the free tier is what makes the
 * pilot affordable and its terms are the ones that apply: Google may use the
 * audio to improve its products, and a person may review it. When the paid tier
 * is switched on, the first sentence changes and the consent version changes
 * with it, so a recorded acceptance always names the words that were accepted.
 */

export const AUDIO_CONSENT_VERSION = "2026-12-29-free-tier";

export const AUDIO_CONSENT_TEXT =
  "Your voice goes to Google to run this call, and on the free tier Google may use it to improve their products and a person may listen to it. We don't keep audio recordings.";

/** The checkbox label, kept next to the text so the two cannot drift apart. */
export const AUDIO_CONSENT_CHECKBOX_LABEL = "I understand and agree to this";

/**
 * Whether this profile has accepted. `profiles.notice_accepted_at` is written
 * only after the box is ticked, so a null means no consent and the call must not
 * start.
 */
export function hasAcceptedConsent(noticeAcceptedAt: string | null | undefined): boolean {
  return typeof noticeAcceptedAt === "string" && noticeAcceptedAt.length > 0;
}
