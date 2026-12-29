/**
 * The audio consent the user must actively accept before their first call.
 *
 * Approved by the owner on 2026-12-29, with one change: the transcript clause is its
 * own sentence, because a reader who skims should still land on it, and "we don't keep
 * audio recordings" followed immediately by "we do keep the written transcript" is the
 * pairing that makes the distinction impossible to misread. The version changed with
 * the words, so an acceptance always names the words that were accepted.
 *
 * It says the free-tier truth plainly, because the free tier is what makes the
 * pilot affordable and its terms are the ones that apply: Google may use the
 * audio to improve its products, and a person may review it. When the paid tier
 * is switched on, the first sentence changes and the consent version changes
 * with it, so a recorded acceptance always names the words that were accepted.
 */

export const AUDIO_CONSENT_VERSION = "2026-12-29-free-tier-2";

export const AUDIO_CONSENT_TEXT =
  "Your voice goes to Google to run this call, and on the free tier Google may use it to improve their products and a person may listen to it. We don't keep audio recordings. We do keep the written transcript of what was said, so we can write your report.";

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
