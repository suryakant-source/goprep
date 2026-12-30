/**
 * The signature shape (plan 10.0): one window of the building, and the same window
 * as a day in the week strip. Lit is done, open glows blue, dark is locked, rest is
 * an outline with a dash.
 */
export type WindowState = "dark" | "open" | "lit" | "rest" | "today";

export function Window({
  state,
  label,
  children,
}: {
  state: WindowState;
  label: string;
  children?: React.ReactNode;
}) {
  const styles: Record<WindowState, string> = {
    dark: "bg-navy-soft text-white/50 border-transparent",
    open: "bg-blue text-white border-blue shadow-[0_0_0_4px_rgba(37,99,235,0.18)]",
    lit: "bg-lime text-navy border-lime",
    rest: "bg-card text-muted border-dashed border-line",
    today: "bg-card text-navy border-blue",
  };
  return (
    <div className={`flex min-h-11 flex-col items-center justify-center rounded-lg border px-2 py-2 text-sm ${styles[state]}`}>
      <span className="text-center leading-tight">{children ?? label}</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
