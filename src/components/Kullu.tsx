/**
 * Kullu, the coach: a clay cup with marigold steam, from the screens PDF page 2.
 *
 * Drawn inline so it ships with the page, scales without a raster, and never waits
 * on a network request: the sign-in screen is the first thing anyone sees.
 */
export function Kullu({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 210"
      role="img"
      aria-label="Kullu, a smiling clay cup with steam rising"
      className={className}
    >
      {/* steam */}
      <g stroke="#ffab1a" strokeWidth="9" strokeLinecap="round" fill="none">
        <path d="M82 46c-8-9-8-16 0-24" />
        <path d="M100 42c-9-11-9-20 0-30" />
        <path d="M118 46c8-9 8-16 0-24" />
      </g>

      {/* handles */}
      <path d="M52 108c-16 4-22 16-16 27 5 10 17 12 26 8" fill="none" stroke="#b25a33" strokeWidth="11" strokeLinecap="round" />
      <path d="M148 108c16 4 22 16 16 27-5 10-17 12-26 8" fill="none" stroke="#b25a33" strokeWidth="11" strokeLinecap="round" />

      {/* body */}
      <path d="M48 86h104l-8 74a16 16 0 0 1-16 14H72a16 16 0 0 1-16-14z" fill="#c1653c" />
      {/* rim */}
      <ellipse cx="100" cy="86" rx="52" ry="16" fill="#a9502c" />
      <ellipse cx="100" cy="86" rx="42" ry="11" fill="#4a2417" />
      {/* base ring and feet */}
      <rect x="52" y="152" width="96" height="10" rx="5" fill="#a9502c" />
      <rect x="70" y="168" width="16" height="14" rx="6" fill="#8f4526" />
      <rect x="114" y="168" width="16" height="14" rx="6" fill="#8f4526" />

      {/* face */}
      <g stroke="#1f2a44" strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M74 108c4-6 12-6 16 0" />
        <path d="M110 108c4-6 12-6 16 0" />
      </g>
      <circle cx="70" cy="122" r="8" fill="#f0a48a" />
      <circle cx="130" cy="122" r="8" fill="#f0a48a" />
      <path d="M86 124c4 12 24 12 28 0z" fill="#4a2417" />
      <path d="M94 133c4 4 8 4 12 0z" fill="#e86f8a" />
    </svg>
  );
}
