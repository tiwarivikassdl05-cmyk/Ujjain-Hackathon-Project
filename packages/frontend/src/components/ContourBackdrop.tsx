import React from 'react';

/** Subtle open-cast mine topographic contour lines (decorative, offline inline SVG). */
export const ContourBackdrop: React.FC = () => (
  <svg
    className="pointer-events-none fixed inset-0 w-full h-full opacity-[0.14] z-0"
    viewBox="0 0 1440 900"
    preserveAspectRatio="xMidYMid slice"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M-80 140 C 180 60, 420 220, 720 150 C 980 90, 1220 210, 1520 120"
      stroke="#2F6BFF"
      strokeWidth="1"
    />
    <path
      d="M-80 210 C 200 130, 460 300, 760 220 C 1020 150, 1260 270, 1520 190"
      stroke="#22D3EE"
      strokeWidth="0.9"
    />
    <path
      d="M-80 290 C 220 210, 500 370, 810 300 C 1060 240, 1280 350, 1520 265"
      stroke="#2F6BFF"
      strokeWidth="0.85"
      strokeOpacity="0.8"
    />
    <path
      d="M-80 560 C 240 480, 490 640, 790 560 C 1050 490, 1290 620, 1520 540"
      stroke="#22D3EE"
      strokeWidth="0.9"
      strokeOpacity="0.7"
    />
    <path
      d="M-80 650 C 250 565, 520 735, 840 650 C 1090 580, 1300 710, 1520 625"
      stroke="#2F6BFF"
      strokeWidth="1"
      strokeOpacity="0.7"
    />
    <path
      d="M-80 740 C 260 660, 560 820, 880 745 C 1130 685, 1330 795, 1520 715"
      stroke="#22D3EE"
      strokeWidth="0.8"
      strokeOpacity="0.6"
    />
    <ellipse cx="1180" cy="180" rx="220" ry="110" stroke="#2F6BFF" strokeWidth="0.8" strokeOpacity="0.6" />
    <ellipse cx="1180" cy="180" rx="150" ry="72" stroke="#22D3EE" strokeWidth="0.8" strokeOpacity="0.55" />
    <ellipse cx="1180" cy="180" rx="82" ry="38" stroke="#2F6BFF" strokeWidth="0.8" strokeOpacity="0.5" />
    <ellipse cx="220" cy="700" rx="240" ry="115" stroke="#22D3EE" strokeWidth="0.8" strokeOpacity="0.5" />
    <ellipse cx="220" cy="700" rx="160" ry="74" stroke="#2F6BFF" strokeWidth="0.8" strokeOpacity="0.45" />
  </svg>
);
