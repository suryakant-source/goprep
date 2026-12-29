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
 * Default model per provider. `gemini-3.8-flash` is a fast text model that the
 * free tier covers; the stronger Gemini 4 models (argon, neon, carbon) are a
 * one-variable change if the reports read thin. `claude-opus-5-6` needs 30-day
 * data retention on the Anthropic org, so it is only a choice once that org
 * exists.
 */
export const DEFAULT_REPORT_MODEL: Record<ReportProvider, string> = {
  gemini: "gemini-3.8-flash",
  anthropic: "claude-opus-5-6",
};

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
