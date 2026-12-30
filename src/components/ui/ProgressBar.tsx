/** A thin progress bar with a real accessible value, not a decorative stripe. */
export function ProgressBar({ value, max = 100, label }: { value: number; max?: number; label: string }) {
  const percent = max <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className="h-2 w-full overflow-hidden rounded-full bg-line"
    >
      <div className="h-full rounded-full bg-blue transition-[width] duration-300" style={{ width: `${percent}%` }} />
    </div>
  );
}
