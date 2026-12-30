import { scoreBand } from "@/lib/scoring/scoreCall";

/**
 * The score, as a dial. The number is the largest thing; the band word sits under
 * it, and the colour never turns red for a weak score - a low number is
 * information, not a failure.
 */
export function ScoreDial({ score, size = 128 }: { score: number; size?: number }) {
  const safe = Math.min(100, Math.max(0, Math.round(score)));
  const radius = size / 2 - 8;
  const circumference = 2 * Math.PI * radius;
  const filled = (safe / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Score ${safe} out of 100, ${scoreBand(safe)}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-line)" strokeWidth={8} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-blue)"
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-navy" style={{ fontSize: size / 3.2, fontWeight: 700 }}>
          {safe}
        </text>
      </svg>
      <p className="text-sm text-muted">{scoreBand(safe)}</p>
    </div>
  );
}
