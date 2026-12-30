import { optionalEnv } from "@/lib/env";

/**
 * The report side of the provider switch, mirroring lib/realtime/provider.ts.
 *
 * The report was going to be Anthropic's Claude. For the pilot it is Gemini, so
 * there is one provider, one key and a free tier - and the Anthropic path stays
 * possible behind this interface rather than being deleted and rebuilt later.
 *
 * The prompt and the post-processing are provider-neutral: buildReportInput and
 * postProcess know nothing about who wrote the answer.
 */

export type ReportProvider = "gemini" | "anthropic";

export const DEFAULT_REPORT_PROVIDER: ReportProvider = "gemini";

/**
 * Default model per provider (plan 9.2). `gemini-3.5-flash-lite` is the default
 * and `gemini-3.8-flash` the fallback: the flash model's price doubles on 1
 * January 2027, and it answered 503 on launch night. The plan makes the switch
 * conditional on passing 6.4 (agreement with a human rater on 20 real
 * transcripts), which cannot be run until real transcripts exist - see
 * tests/golden/README.md. `claude-opus-5-6` needs 30-day data retention on the
 * Anthropic org, so it is only a choice once that org exists.
 */
export const DEFAULT_REPORT_MODEL: Record<ReportProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-opus-5-6",
};

/** The second Gemini model tried when the first does not answer (plan 19). */
export const DEFAULT_REPORT_FALLBACK_MODEL = "gemini-3.8-flash";

export function readReportFallbackModel(): string {
  return optionalEnv("REPORT_FALLBACK_MODEL", DEFAULT_REPORT_FALLBACK_MODEL);
}

export function readReportProvider(): ReportProvider {
  const raw = optionalEnv("REPORT_PROVIDER", DEFAULT_REPORT_PROVIDER).toLowerCase();
  return raw === "anthropic" ? "anthropic" : "gemini";
}

export function readReportModel(provider: ReportProvider): string {
  return optionalEnv("REPORT_MODEL", DEFAULT_REPORT_MODEL[provider]);
}

export function reportApiKeyVariable(provider: ReportProvider): string {
  return provider === "gemini" ? "GOOGLE_AI_STUDIO_API_KEY" : "ANTHROPIC_API_KEY";
}
