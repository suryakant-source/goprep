import type { ReactNode } from "react";

/**
 * The one way to say something went wrong, something is worth knowing, or something
 * needs an action. Every notice carries a next step when one exists: a message with
 * no way forward is a dead end (plan 10, the four states).
 */
export function Notice({
  tone,
  title,
  children,
  action,
}: {
  tone: "info" | "warn" | "error";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    info: "bg-blue-soft text-navy border-blue/30",
    warn: "bg-warn-bg text-warn border-warn/30",
    error: "bg-bad-bg text-bad border-bad/30",
  } as const;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-card border p-4 ${tones[tone]}`}>
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className="text-sm">{children}</div>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
