import type { ReactNode } from "react";

/** A small quiet label: a goal, a filter, a state. */
export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "done" | "open" }) {
  const tones = {
    neutral: "bg-ground text-muted border-line",
    done: "bg-lime/30 text-navy border-lime",
    open: "bg-blue-soft text-blue border-blue/30",
  } as const;
  return (
    <span className={`inline-flex min-h-8 items-center rounded-full border px-3 text-sm ${tones[tone]}`}>
      {children}
    </span>
  );
}
