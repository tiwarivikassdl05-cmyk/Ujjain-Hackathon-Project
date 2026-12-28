import React from 'react';

interface MineGuardMarkProps {
  className?: string;
}

/** Custom geometric emblem: protective shield framing radar arcs and a vehicle beacon dot. */
export const MineGuardMark: React.FC<MineGuardMarkProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M16 3L27 7.5V15.5C27 22 22.3 27.1 16 29C9.7 27.1 5 22 5 15.5V7.5L16 3Z"
      fill="#161f2b"
      stroke="#f59e0b"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path
      d="M10.5 16.5C12 13.7 13.9 12.2 16 12.2C18.1 12.2 20 13.7 21.5 16.5"
      stroke="#38bdf8"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M12.6 19.2C13.6 17.5 14.8 16.6 16 16.6C17.2 16.6 18.4 17.5 19.4 19.2"
      stroke="#38bdf8"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeOpacity="0.8"
    />
    <circle cx="16" cy="21.5" r="2.1" fill="#f59e0b" />
  </svg>
);
