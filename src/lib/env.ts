/**
 * Environment reads.
 *
 * Nothing here runs at import time: the app boots, builds and renders with an
 * empty environment. A missing variable is reported at the point of use, with a
 * message that names it, instead of crashing the process at startup.
 */

export class MissingEnvError extends Error {
  readonly variable: string;

  constructor(variable: string) {
    super(
      `Missing environment variable ${variable}. ` +
        `Set it in .env.local for local work (see .env.example) or in the host's secret settings.`,
    );
    this.name = "MissingEnvError";
    this.variable = variable;
  }
}

/** Read a required variable. Throws MissingEnvError when it is unset or blank. */
export function requireEnv(variable: string): string {
  const value = process.env[variable];
  if (value === undefined || value.trim() === "") {
    throw new MissingEnvError(variable);
  }
  return value.trim();
}

/** Read an optional variable, falling back when it is unset or blank. */
export function optionalEnv(variable: string, fallback: string): string {
  const value = process.env[variable];
  if (value === undefined || value.trim() === "") return fallback;
  return value.trim();
}
