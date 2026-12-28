import React from 'react';

interface OceanBackdropProps {
  /** Pauses drifting motion completely (used when overall status is NO DATA). */
  pauseMotion?: boolean;
}

export const OceanBackdrop: React.FC<OceanBackdropProps> = ({ pauseMotion = false }) => {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      style={{ backgroundColor: '#E4EBF0' }}
      aria-hidden="true"
    >
      <div
        className={`absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full blur-[90px] opacity-75 ${
          pauseMotion ? '' : 'oc-blob-a'
        }`}
        style={{ backgroundColor: '#B4D3EF' }}
      />
      <div
        className={`absolute top-[18%] -right-28 w-[520px] h-[520px] rounded-full blur-[100px] opacity-70 ${
          pauseMotion ? '' : 'oc-blob-b'
        }`}
        style={{ backgroundColor: '#B6E2E6' }}
      />
      <div
        className={`absolute -bottom-32 left-[28%] w-[560px] h-[560px] rounded-full blur-[105px] opacity-80 ${
          pauseMotion ? '' : 'oc-blob-c'
        }`}
        style={{ backgroundColor: '#CFE0F3' }}
      />
    </div>
  );
};
