import React from 'react';

interface TitleScreenProps {
  visible: boolean;
  isFullscreen: boolean;
  onStart: () => void;
  onToggleFullscreen: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = React.memo(({
  visible,
  isFullscreen,
  onStart,
  onToggleFullscreen,
}) => {
  return (
    <div id="title-screen" className={visible ? '' : 'hidden'}>
      <div className="title-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <svg
            width="240"
            height="46"
            viewBox="0 0 260 48"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="PurzaBazaar"
          >
            <rect width="42" height="42" y="3" rx="9" fill="#F59E0B" />
            <path
              d="M11 30C11 26 14 23 18 23H24C28 23 31 26 31 30V33H11V30Z"
              fill="#0F172A"
            />
            <circle cx="15" cy="34" r="3" fill="#F8FAFC" />
            <circle cx="27" cy="34" r="3" fill="#F8FAFC" />
            <path
              d="M16 14L21 10L26 14L24 20H18L16 14Z"
              stroke="#0F172A"
              strokeWidth="2.2"
              fill="#FEF3C7"
            />
            <text
              x="52"
              y="26"
              fill="#F8FAFC"
              fontFamily="system-ui,-apple-system,sans-serif"
              fontSize="21"
              fontWeight="800"
              letterSpacing="-0.4"
            >
              Purza<tspan fill="#F59E0B">Bazaar</tspan>
            </text>
            <text
              x="52"
              y="40"
              fill="#94A3B8"
              fontFamily="system-ui,-apple-system,sans-serif"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.6"
            >
              CAR SPARE PARTS SIM
            </text>
          </svg>
        </div>

        <span className="stage-badge">PurzaBazaar • HD 60 FPS Edition</span>
        <p className="title-sub">
          Full 3D Auto Parts Store chalayein: Counter 3 PC se wholesale stock aur 32+ online marketing orders
          Delivery Truck par dispatch karein, shelves bharein, aur Auto Cashier + Worker manage karein!
        </p>

        <div className="title-btns">
          <button id="btn-start" type="button" className="primary-btn" onClick={onStart}>
            Dukaan Kholain
          </button>
          <button
            id="btn-fullscreen-title"
            type="button"
            className="secondary-btn"
            onClick={onToggleFullscreen}
          >
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>

        <div className="controls-line">
          Left Stick: Chalna • Right Drag: Dekhna • Tap Prompt / USE: PC, Box, Shelf, Billing
        </div>
      </div>
    </div>
  );
});
