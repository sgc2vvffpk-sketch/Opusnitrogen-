interface OpusStarburstProps {
  size?: number;
  className?: string;
}

export function OpusStarburst({ size = 44, className = "" }: OpusStarburstProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="opusai-splatter-blue"
          x1="10"
          y1="8"
          x2="54"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="var(--accent-hi)" />
          <stop offset="52%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <radialGradient
          id="opusai-splatter-gloss"
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(26 22) rotate(55) scale(18)"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
          <stop offset="65%" stopColor="#93c5fd" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Main Blue Paint Splatter (🫟) */}
      <path
        d="M32.4 12.2c2.1 0 3.3 2.5 4.4 4.6 1 1.8 2.1 2.4 3.7 1.4 1.9-1.2 4-3.7 5.7-2.6 1.8 1.1.3 4.3-.9 6.3-1.1 1.9-.6 3.2 1.4 3.8 2.4.8 6.4.4 6.9 2.7.5 2.2-3.4 3.9-5.8 4.9-2.2.9-2.7 2.4-1.3 4.3 1.7 2.3 5 4.5 3.6 6.6-1.5 2.1-5.2-.1-7.4-1.5-2.1-1.3-3.5-.7-4.1 1.7-.7 2.9-.8 7.5-3.4 7.7-2.7.2-3.7-4.2-4.6-6.9-.7-2.1-2-2.6-4-1.3-2.5 1.7-5.8 4.9-7.8 3.2-1.9-1.6.7-5 2.3-7.3 1.4-2 1-3.4-1.2-4.1-2.6-.8-7.4-1.4-7.4-4 0-2.5 4.6-3.2 7.3-3.9 2.3-.6 2.9-2 1.5-4-1.6-2.4-4.6-5.5-2.8-7.3 1.8-1.8 4.9 1.4 7 3.1 1.8 1.5 3.2 1 3.9-1.3.7-2.4 1-6 3-6Z"
        fill="url(#opusai-splatter-blue)"
      />

      {/* Glossy Depth Highlight */}
      <path
        d="M32.4 12.2c2.1 0 3.3 2.5 4.4 4.6 1 1.8 2.1 2.4 3.7 1.4 1.9-1.2 4-3.7 5.7-2.6 1.8 1.1.3 4.3-.9 6.3-1.1 1.9-.6 3.2 1.4 3.8 2.4.8 6.4.4 6.9 2.7.5 2.2-3.4 3.9-5.8 4.9-2.2.9-2.7 2.4-1.3 4.3 1.7 2.3 5 4.5 3.6 6.6-1.5 2.1-5.2-.1-7.4-1.5-2.1-1.3-3.5-.7-4.1 1.7-.7 2.9-.8 7.5-3.4 7.7-2.7.2-3.7-4.2-4.6-6.9-.7-2.1-2-2.6-4-1.3-2.5 1.7-5.8 4.9-7.8 3.2-1.9-1.6.7-5 2.3-7.3 1.4-2 1-3.4-1.2-4.1-2.6-.8-7.4-1.4-7.4-4 0-2.5 4.6-3.2 7.3-3.9 2.3-.6 2.9-2 1.5-4-1.6-2.4-4.6-5.5-2.8-7.3 1.8-1.8 4.9 1.4 7 3.1 1.8 1.5 3.2 1 3.9-1.3.7-2.4 1-6 3-6Z"
        fill="url(#opusai-splatter-gloss)"
      />

      {/* Outer Splash Droplets */}
      <circle cx="14.5" cy="14" r="3" fill="url(#opusai-splatter-blue)" />
      <circle cx="51.5" cy="13.5" r="2.6" fill="url(#opusai-splatter-blue)" />
      <circle cx="55.5" cy="36.5" r="2.5" fill="url(#opusai-splatter-blue)" />
      <circle cx="48" cy="52" r="2.9" fill="url(#opusai-splatter-blue)" />
      <circle cx="14" cy="49.5" r="2.6" fill="url(#opusai-splatter-blue)" />
      <circle cx="8" cy="27.5" r="2.2" fill="url(#opusai-splatter-blue)" />
      <circle cx="38.5" cy="7.5" r="2" fill="url(#opusai-splatter-blue)" />

      {/* Specular Shine Accent */}
      <path
        d="M25.5 23.8c1.9-2.2 5-3 7.6-1.8"
        stroke="#ffffff"
        strokeOpacity="0.65"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="22.8" cy="28" r="1.4" fill="#ffffff" fillOpacity="0.6" />
    </svg>
  );
}
