import type { ReactNode } from "react";

/** A white card with the one border and the one radius. */
export function Card({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  return <Tag className={`rounded-card border border-line bg-card p-4 ${className}`}>{children}</Tag>;
}
