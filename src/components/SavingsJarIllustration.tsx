import React from 'react';

interface SavingsJarIllustrationProps {
  percentage: number;
  color: string;
  isCompleted?: boolean;
  label?: string;
}

/**
 * Custom vector SVG illustration of an apothecary/mason savings jar whose liquid fill
 * dynamically reflects saved progress from 0% to 100%.
 */
export const SavingsJarIllustration: React.FC<SavingsJarIllustrationProps> = ({
  percentage,
  color,
  isCompleted = false,
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  // Interior jar body runs from y=34 to y=132 (total height 98)
  const fillHeight = (clamped / 100) * 94;
  const liquidTop = 132 - fillHeight;
  const clipId = React.useId().replace(/:/g, '');

  return (
    <svg
      viewBox="0 0 120 148"
      className="w-24 h-28 select-none shrink-0"
      role="img"
      aria-label={label ? `${label} jar at ${Math.round(clamped)}%` : `Savings jar at ${Math.round(clamped)}%`}
    >
      <defs>
        <clipPath id={`jar-clip-${clipId}`}>
          <path d="M30 36 C22 40 20 48 20 58 L20 118 C20 129 27 135 38 135 L82 135 C93 135 100 129 100 118 L100 58 C100 48 98 40 90 36 Z" />
        </clipPath>
        <linearGradient id={`jar-glass-${clipId}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
          <stop offset="25%" stopColor="currentColor" stopOpacity="0.01" />
          <stop offset="85%" stopColor="currentColor" stopOpacity="0.04" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.09" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <ellipse cx="60" cy="140" rx="34" ry="4" fill="currentColor" opacity="0.08" />

      {/* Jar interior background */}
      <path
        d="M30 36 C22 40 20 48 20 58 L20 118 C20 129 27 135 38 135 L82 135 C93 135 100 129 100 118 L100 58 C100 48 98 40 90 36 Z"
        fill={`url(#jar-glass-${clipId})`}
      />

      {/* Dynamic liquid fill inside clipped jar */}
      <g clipPath={`url(#jar-clip-${clipId})`}>
        {clamped > 0 && (
          <>
            <rect
              x="18"
              y={liquidTop}
              width="84"
              height={fillHeight + 8}
              fill={color}
              opacity="0.34"
            />
            <path
              d={`M18 ${liquidTop} Q39 ${liquidTop - 3} 60 ${liquidTop} T102 ${liquidTop} L102 140 L18 140 Z`}
              fill={color}
              opacity="0.72"
            />
            {/* Subtle coin/pebble details inside fill */}
            {clamped >= 20 && (
              <circle cx="42" cy={Math.min(126, liquidTop + 14)} r="3.5" fill="#FFFFFF" opacity="0.28" />
            )}
            {clamped >= 45 && (
              <circle cx="72" cy={Math.min(124, liquidTop + 20)} r="2.5" fill="#FFFFFF" opacity="0.35" />
            )}
            {clamped >= 70 && (
              <circle cx="56" cy={Math.min(122, liquidTop + 10)} r="2" fill="#FFFFFF" opacity="0.3" />
            )}
          </>
        )}
      </g>

      {/* Glass reflection highlight */}
      <path
        d="M28 54 L28 116 C28 122 31 126 36 127"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M92 60 L92 110"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
      />

      {/* Jar outer glass outline */}
      <path
        d="M34 32 L34 35 C23 40 20 48 20 58 L20 118 C20 129 27 135 38 135 L82 135 C93 135 100 129 100 118 L100 58 C100 48 97 40 86 35 L86 32"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.26"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Jar neck collar */}
      <rect
        x="32"
        y="24"
        width="56"
        height="8"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.6"
      />

      {/* Natural sage/wood lid */}
      <rect x="35" y="12" width="50" height="12" rx="4" fill={color} opacity="0.88" />
      <line x1="42" y1="16" x2="78" y2="16" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round" />

      {/* Center percentage label etched subtly */}
      <text
        x="60"
        y="88"
        textAnchor="middle"
        className="font-mono-num"
        fontSize="13"
        fontWeight="600"
        fill="currentColor"
        opacity={clamped >= 52 ? 0.92 : 0.78}
      >
        {Math.round(clamped)}%
      </text>

      {/* Celebratory checkmark seal at 100% */}
      {isCompleted && (
        <g transform="translate(82, 34)">
          <circle cx="10" cy="10" r="10" fill="#6E9E82" />
          <path
            d="M6 10.2 L8.8 13 L14.5 7.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};
