import React, { useState } from 'react';

export const PortraitHint: React.FC = () => {
  const [dismissed, setDismissed] = useState(false);

  return (
    <div id="portrait-hint" className={dismissed ? '' : 'show-portrait'}>
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
        <rect x="7" y="2" width="10" height="20" rx="2" stroke="#F59E0B" strokeWidth="2" />
        <path
          d="M17 12L21 8M21 8V11M21 8H18"
          stroke="#34D399"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div style={{ fontSize: 16, fontWeight: 800 }}>Behtar Experience Ke Liye Phone Rotate Karein</div>
      <div style={{ fontSize: 12.5, color: '#94a3b8', maxWidth: 280 }}>
        PurzaBazaar landscape mode ke liye design kiya gaya hai.
      </div>
      <button
        type="button"
        className="secondary-btn"
        id="btn-dismiss-portrait"
        onClick={() => setDismissed(true)}
      >
        Portrait Mein Jaari Rakhein
      </button>
    </div>
  );
};
