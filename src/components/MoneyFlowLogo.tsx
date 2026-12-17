import React from 'react';

interface MoneyFlowLogoProps {
  className?: string;
}

export const MoneyFlowLogo: React.FC<MoneyFlowLogoProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="mf-logo-bg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#86A48A" />
        <stop offset="100%" stopColor="#5D765F" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mf-logo-bg)" />
    <path
      d="M16 42V25.5C16 23.2 18.7 22 20.4 23.5L30.2 32.3C31.2 33.2 32.8 33.2 33.8 32.3L43.6 23.5C45.3 22 48 23.2 48 25.5V42"
      stroke="#FFFFFF"
      strokeWidth="4.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16 41.5C21.5 41.5 24.5 36.5 32 36.5C39.5 36.5 42.5 32.5 48 26.5"
      stroke="#D6E6D7"
      strokeWidth="2.6"
      strokeLinecap="round"
      opacity="0.9"
    />
    <circle cx="48" cy="22" r="2.6" fill="#FFFFFF" />
  </svg>
);
