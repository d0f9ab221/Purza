import React, { useRef } from 'react';
import { PARTS_BY_ID, fmtPKR } from '../data/catalog';
import { PartIcon } from '../data/partIcons';
import type { PurzaEngine } from '../game/engine/PurzaEngine';
import type { GameSnapshot } from '../types/game';

interface GameHUDProps {
  snapshot: GameSnapshot;
  engine: PurzaEngine | null;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
  onTogglePhone: () => void;
  onOpenOrderProfile: (orderId: string) => void;
}

const TUTORIAL_STEPS = [
  {
    step: 1,
    title: 'Step 1/4: Naya Order Accept Karein',
    body: 'Top-Left New Order click karein → Customer profile & items dekh kar Accept Order dabayein.',
  },
  {
    step: 2,
    title: 'Step 2/4: Store Room Se Box Uthayein',
    body: 'Workshop ke peeche Store Room archway jayein aur order wala labeled box [USE/E] se uthayein.',
  },
  {
    step: 3,
    title: 'Step 3/4: TAM 80 Truck Par 1-1 Load Karein',
    body: 'Bahar TAM 80 Flatbed ke paas jayein aur har item box 1-1 truck par load karein [USE/E].',
  },
  {
    step: 4,
    title: 'Step 4/4: Dispatch & GTA GPS Track Karein',
    body: 'Tamam boxes load hone par Truck par [USE/E] ya Phone → Cargo GPS se route par bhejein!',
  },
];

export const GameHUD: React.FC<GameHUDProps> = React.memo(({
  snapshot,
  engine,
  onOpenSettings,
  onToggleFullscreen,
  onTogglePhone,
  onOpenOrderProfile,
}) => {
  const knobRef = useRef<HTMLDivElement | null>(null);
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const lookTouchIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookMouseDownRef = useRef(false);

  const {
    gameState,
    heldBox,
    wholesaleOrders,
    marketingOrders,
    latestOrderNotification,
    truckActive,
    truckCargoItems,
    interactLabel,
    phoneOpen,
    tutorialStep,
    tutorialDone,
  } = snapshot;

  const hrs = String(Math.floor(gameState.dayTime / 60)).padStart(2, '0');
  const mins = String(Math.floor(gameState.dayTime % 60)).padStart(2, '0');

  const readyMarketingCount = marketingOrders.filter(
    (o) => o.status === 'Ready to Load' || o.status === 'Accepted' || o.status === 'Pending Online Order'
  ).length;

  const pendingOrdersCount = marketingOrders.filter(
    (o) => o.status === 'Pending Online Order'
  ).length;

  const activeTut = TUTORIAL_STEPS[Math.min(TUTORIAL_STEPS.length - 1, Math.max(0, tutorialStep))];

  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const zone = joyZoneRef.current;
    const knob = knobRef.current;
    if (!zone || !knob) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    engine?.setJoystickInput(dx / maxR, dy / maxR);
  };

  const resetJoystick = () => {
    joyTouchIdRef.current = null;
    if (knobRef.current) knobRef.current.style.transform = 'translate3d(0,0,0)';
    engine?.setJoystickInput(0, 0);
  };

  return (
    <div id="hud" className={snapshot.gameStarted ? 'active' : ''}>
      <div className="top-bar">
        <div className="hud-cluster">
          <div className="hud-chip" id="hud-cash">
            <span className="pkr">{fmtPKR(gameState.cash)}</span>
          </div>
          <div className="hud-chip" id="hud-day-time">
            Day {gameState.day} • {hrs}:{mins}
          </div>
          <div className="hud-chip" id="hud-rating">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="#FBBF24">
              <path d="M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z" />
            </svg>
            <span className="gold" id="hud-rating-val">
              {gameState.rating.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="hud-cluster">
          <div className="hud-chip" id="fps-chip">
            FPS: {snapshot.fps || '--'}
          </div>
          <button
            className={`icon-btn ${phoneOpen ? 'phone-active' : ''}`}
            id="btn-phone"
            type="button"
            aria-label="Open Handheld Smartphone (P)"
            onClick={onTogglePhone}
            style={{ position: 'relative' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <rect x="6" y="2" width="12" height="20" rx="2.5" stroke="currentColor" strokeWidth="2" />
              <line x1="10" y1="18.5" x2="14" y2="18.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span>Phone</span>
            {pendingOrdersCount > 0 && (
              <span className="hud-btn-badge">{pendingOrdersCount}</span>
            )}
          </button>
          <button
            className="icon-btn"
            id="btn-mute"
            type="button"
            aria-label="Toggle Sound"
            onClick={() => engine?.toggleMute()}
          >
            {snapshot.isMuted ? (
              <svg id="mute-svg" width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path d="M11 5L6 9H2V15H6L11 19V5Z" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M22 9L16 15M16 9L22 15"
                  stroke="#F87171"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg id="mute-svg" width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path d="M11 5L6 9H2V15H6L11 19V5Z" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M15.5 8.5C16.8 9.8 16.8 14.2 15.5 15.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
          <button className="icon-btn" id="btn-menu" type="button" onClick={onOpenSettings}>
            Menu
          </button>
          <button
            className={`icon-btn ${snapshot.isFullscreen ? 'fs-active' : ''}`}
            id="btn-fs-hud"
            type="button"
            aria-label="Toggle Fullscreen"
            onClick={onToggleFullscreen}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Top-Left Stacked Incoming Order Alert + Held Box Badge (Visible even when Phone is closed!) */}
      <div className="hud-left-stack">
        {snapshot.gameStarted && latestOrderNotification && !phoneOpen && (
          <div id="order-alert-toast" role="status" aria-live="polite">
            <div className="oat-head">
              <span className="oat-tag">NEW ORDER · {latestOrderNotification.id}</span>
              <span className="oat-total">{fmtPKR(latestOrderNotification.total)}</span>
              <button
                type="button"
                className="oat-close"
                aria-label="Dismiss order notification"
                onClick={() => engine?.dismissOrderNotification()}
              >
                ✕
              </button>
            </div>

            <div className="oat-cust-row">
              <img
                src={
                  latestOrderNotification.customer?.avatarUrl ||
                  'https://randomuser.me/api/portraits/men/11.jpg'
                }
                alt={latestOrderNotification.customer?.name || 'Customer'}
                referrerPolicy="no-referrer"
                className="oat-avatar"
              />
              <div className="min-w-0 flex-1">
                <div className="oat-cust-name">
                  {latestOrderNotification.customer?.name || 'Online Customer'}
                </div>
                <div className="oat-cust-city">
                  {latestOrderNotification.customer?.city || 'Lahore'} ·{' '}
                  {latestOrderNotification.items.length} Items
                </div>
              </div>
              <button
                type="button"
                className="oat-open-btn"
                onClick={() => onOpenOrderProfile(latestOrderNotification.id)}
              >
                Profile & Accept →
              </button>
            </div>

            <div className="oat-items-row">
              {latestOrderNotification.items.slice(0, 4).map((it) => (
                <div key={it.partId} className="oat-item-chip">
                  <PartIcon partId={it.partId} size={18} />
                  <span>
                    {it.qty}x {PARTS_BY_ID[it.partId]?.name || it.partId}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div id="carry-badge" className={heldBox ? 'visible' : ''}>
          {heldBox && <PartIcon partId={heldBox.partId} size={22} />}
          <span id="carry-text">
            {heldBox
              ? `${heldBox.partName} (${heldBox.qty} PCS) → TAM 80 Truck / Rack par rakhein`
              : ''}
          </span>
          <button
            id="btn-drop-box"
            type="button"
            className="icon-btn"
            style={{ height: 22, fontSize: 10 }}
            onClick={() => engine?.dropHeldBox()}
          >
            Drop
          </button>
        </div>
      </div>

      {/* First-Time Interactive Tutorial Guide */}
      {snapshot.gameStarted && !tutorialDone && !phoneOpen && (
        <div id="tutorial-banner" role="region" aria-label="First-Time Tutorial">
          <div className="tut-head">
            <span className="tut-title">{activeTut.title}</span>
            <button
              type="button"
              className="tut-skip"
              onClick={() => engine?.skipTutorial()}
            >
              Skip
            </button>
          </div>
          <div className="tut-body">{activeTut.body}</div>
        </div>
      )}

      <div
        id="delivery-badge"
        className={
          !phoneOpen &&
          (wholesaleOrders.length > 0 ||
            truckActive ||
            truckCargoItems.length > 0 ||
            readyMarketingCount > 0)
            ? 'visible'
            : ''
        }
      >
        {wholesaleOrders.length > 0
          ? `Rider aa raha hai (${Math.max(1, Math.ceil(wholesaleOrders[0].eta))}s)`
          : truckActive
            ? 'TAM 80 Flatbed En Route'
            : `TAM 80 Cargo: ${truckCargoItems.length}/8 Boxes · ${readyMarketingCount} Orders`}
      </div>

      <div id="crosshair" className={interactLabel ? 'target' : ''} />

      <div
        id="interact-prompt"
        className={interactLabel ? 'visible' : ''}
        onClick={() => engine?.triggerAction()}
      >
        {interactLabel || ''}
      </div>

      <div
        id="look-zone"
        onTouchStart={(e) => {
          if (lookTouchIdRef.current !== null) return;
          const t = e.changedTouches[0];
          if (!t) return;
          lookTouchIdRef.current = t.identifier;
          lastLookPosRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === lookTouchIdRef.current) {
              const dx = t.clientX - lastLookPosRef.current.x;
              const dy = t.clientY - lastLookPosRef.current.y;
              lastLookPosRef.current = { x: t.clientX, y: t.clientY };
              engine?.addLookDelta(dx, dy, true);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
              lookTouchIdRef.current = null;
              break;
            }
          }
        }}
        onTouchCancel={() => {
          lookTouchIdRef.current = null;
        }}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          lookMouseDownRef.current = true;
          lastLookPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onMouseMove={(e) => {
          if (!lookMouseDownRef.current) return;
          const dx = e.clientX - lastLookPosRef.current.x;
          const dy = e.clientY - lastLookPosRef.current.y;
          lastLookPosRef.current = { x: e.clientX, y: e.clientY };
          engine?.addLookDelta(dx, dy, false);
        }}
        onMouseUp={() => {
          lookMouseDownRef.current = false;
        }}
        onMouseLeave={() => {
          lookMouseDownRef.current = false;
        }}
      />

      <div
        id="joystick-zone"
        ref={joyZoneRef}
        aria-label="Move Joystick"
        onTouchStart={(e) => {
          e.preventDefault();
          if (joyTouchIdRef.current !== null) return;
          const t = e.changedTouches[0];
          if (!t) return;
          joyTouchIdRef.current = t.identifier;
          updateJoystickFromPoint(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joyTouchIdRef.current) {
              updateJoystickFromPoint(t.clientX, t.clientY);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
              resetJoystick();
              break;
            }
          }
        }}
        onTouchCancel={resetJoystick}
      >
        <div className="joy-base">
          <div className="joy-knob" id="joy-knob" ref={knobRef} />
        </div>
      </div>

      <button
        id="action-btn"
        type="button"
        className={interactLabel ? 'ready' : ''}
        onTouchStart={(e) => {
          e.preventDefault();
          engine?.triggerAction();
        }}
        onClick={() => engine?.triggerAction()}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M12 3V15M12 3L8 7M12 3L16 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M5 17H19V21H5V17Z" stroke="currentColor" strokeWidth="2" />
        </svg>
        <span id="action-btn-label">{interactLabel ? 'USE' : 'ACT'}</span>
      </button>
    </div>
  );
});
