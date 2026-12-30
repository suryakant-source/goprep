import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet";

const STYLES: Record<Variant, string> = {
  primary: "bg-blue text-white hover:bg-blue/90 disabled:bg-blue/40",
  secondary: "bg-card text-navy border border-line hover:bg-ground disabled:text-muted",
  quiet: "bg-transparent text-blue hover:underline disabled:text-muted",
};

/**
 * The one button. 44px tall because a thumb on a bus is not a mouse, and `aria-busy`
 * rather than a swapped label so a screen reader hears the same name throughout.
 */
export function Button({
  variant = "primary",
  busy = false,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-busy={busy || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors ${STYLES[variant]} ${className}`}
      {...rest}
    >
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : null}
      {children}
    </button>
  );
}
