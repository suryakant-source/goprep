import type { ReactNode } from "react";

/** Title, an optional subtitle, and a slot on the right for the gear or a count. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 py-4">
      <div>
        <h1 className="text-[28px] font-bold leading-8 text-navy">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}
