import React, { useEffect, useMemo, useState } from 'react';
import {
  MARKETING_PRESETS,
  PARTS_BY_ID,
  PARTS_CATALOG,
  fmtPKR,
} from '../data/catalog';
import type { PurzaEngine } from '../game/engine/PurzaEngine';
import type { GameSnapshot } from '../types/game';
import { GtaCargoMap } from './GtaCargoMap';

export type PhoneAppId =
  | 'home'
  | 'map'
  | 'marketing'
  | 'orders'
  | 'details'
  | 'stock'
  | 'pricing'
  | 'staff'
  | 'showroom'
  | 'alerts';

interface SmartphoneModalProps {
  open: boolean;
  snapshot: GameSnapshot;
  engine: PurzaEngine | null;
  onClose: () => void;
}

export const SmartphoneModal: React.FC<SmartphoneModalProps> = ({
  open,
  snapshot,
  engine,
  onClose,
}) => {
  const [activeApp, setActiveApp] = useState<PhoneAppId>('home');
  const [orderFilter, setOrderFilter] = useState<'all' | 'ready' | 'pending'>('all');
  const [stockSearch, setStockSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const {
    gameState,
    marketingOrders,
    wholesaleOrders,
    truckActive,
    truckPhase,
    truckTelemetry,
    playerPose,
    cctv,
    isMuted,
  } = snapshot;

  const hrs = String(Math.floor(gameState.dayTime / 60)).padStart(2, '0');
  const mins = String(Math.floor(gameState.dayTime % 60)).padStart(2, '0');

  const readyOrders = useMemo(
    () => marketingOrders.filter((o) => o.status === 'Ready to Load'),
    [marketingOrders]
  );
  const pendingOrders = useMemo(
    () => marketingOrders.filter((o) => o.status === 'Pending Online Order'),
    [marketingOrders]
  );
  const lowStockParts = useMemo(
    () => PARTS_CATALOG.filter((p) => (gameState.stock[p.id] || 0) <= 2),
    [gameState.stock]
  );
  const totalUnits = useMemo(
    () => PARTS_CATALOG.reduce((s, p) => s + (gameState.stock[p.id] || 0), 0),
    [gameState.stock]
  );
  const inventoryValue = useMemo(
    () =>
      PARTS_CATALOG.reduce(
        (s, p) => s + (gameState.stock[p.id] || 0) * p.wholesale,
        0
      ),
    [gameState.stock]
  );

  const activeBoostMult = useMemo(
    () =>
      (gameState.activeCampaigns || []).reduce(
        (m, c) => Math.max(m, c.multiplier),
        1
      ),
    [gameState.activeCampaigns]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'ready') return readyOrders;
    if (orderFilter === 'pending') return pendingOrders;
    return marketingOrders;
  }, [orderFilter, readyOrders, pendingOrders, marketingOrders]);

  const filteredParts = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return PARTS_CATALOG;
    return PARTS_CATALOG.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.cat.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [stockSearch]);

  if (!open) return null;

  const appMeta: Record<PhoneAppId, { title: string; subtitle: string }> = {
    home: { title: 'PurzaOS', subtitle: 'Mobile Store Command' },
    map: { title: 'Cargo GPS', subtitle: 'Los Santos Live Fleet Radar' },
    marketing: { title: 'AdManager', subtitle: 'Campaigns & Traffic Boost' },
    orders: { title: 'Online Orders', subtitle: 'Pack & Truck Dispatch' },
    details: { title: 'Store Pulse', subtitle: 'Revenue, Profit & Stock' },
    stock: { title: 'Quick Buy', subtitle: 'Instant Rider Wholesale' },
    pricing: { title: 'Price Tag', subtitle: 'Live Shelf MRP Control' },
    staff: { title: 'Staff & Ops', subtitle: 'Automation & Day Cycle' },
    showroom: { title: 'Showroom i8', subtitle: 'Turntable & Spotlight Control' },
    alerts: { title: 'Store Feed', subtitle: 'Operational Alerts' },
  };

  const renderAppIcon = (id: PhoneAppId) => {
    switch (id) {
      case 'map':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 6.5L9 4L15 6.5L21 4V17.5L15 20L9 17.5L3 20V6.5Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="11" r="2.3" fill="currentColor" />
          </svg>
        );
      case 'marketing':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 11V13C3 14.1 3.9 15 5 15H7L13 19V5L7 9H5C3.9 9 3 9.9 3 11Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M16.5 8.5C17.8 9.8 17.8 14.2 16.5 15.5M19 6C21.5 9 21.5 15 19 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'orders':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M1 4H15V15H1V4ZM15 8H19L22 11V15H15V8Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="6" cy="17.5" r="2" stroke="currentColor" strokeWidth="2" />
            <circle cx="18" cy="17.5" r="2" stroke="currentColor" strokeWidth="2" />
          </svg>
        );
      case 'details':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 20V12M10 20V6M16 20V10M22 20V4"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'stock':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M12 22V12M20 6.5L12 12M4 6.5L12 12" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        );
      case 'pricing':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M20.59 13.41L13.42 20.58C12.64 21.36 11.37 21.36 10.59 20.58L2 12V2H12L20.59 10.59C21.37 11.37 21.37 12.63 20.59 13.41Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="7" cy="7" r="1.5" fill="currentColor" />
          </svg>
        );
      case 'staff':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="9" cy="7" r="3.5" stroke="currentColor" strokeWidth="2" />
            <path
              d="M3 20C3 16.7 5.7 14 9 14C12.3 14 15 16.7 15 20"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path d="M17 11H22M19.5 8.5V13.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case 'showroom':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M5 13L7 7H17L19 13M3 13H21V17H19V19H16V17H8V19H5V17H3V13Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="6.5" cy="14.5" r="1" fill="currentColor" />
            <circle cx="17.5" cy="14.5" r="1" fill="currentColor" />
          </svg>
        );
      case 'alerts':
      default:
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M18 8C18 4.7 15.3 2 12 2C8.7 2 6 4.7 6 8C6 14 3 16 3 16H21C21 16 18 14 18 8Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M13.7 20C13.3 20.6 12.7 21 12 21C11.3 21 10.7 20.6 10.3 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
    }
  };

  const launcherApps: Array<{
    id: PhoneAppId;
    label: string;
    bg: string;
    badge?: number | string;
  }> = [
    {
      id: 'map',
      label: 'Cargo GPS',
      bg: 'linear-gradient(145deg, #22c55e, #15803d)',
      badge: truckActive ? 'LIVE' : readyOrders.length > 0 ? `${Math.min(8, readyOrders.length)}` : undefined,
    },
    {
      id: 'orders',
      label: 'Orders',
      bg: 'linear-gradient(145deg, #10b981, #047857)',
      badge: readyOrders.length + pendingOrders.length,
    },
    {
      id: 'marketing',
      label: 'Marketing',
      bg: 'linear-gradient(145deg, #f59e0b, #d97706)',
      badge: gameState.activeCampaigns.length > 0 ? `${gameState.activeCampaigns.length}` : undefined,
    },
    {
      id: 'details',
      label: 'Store Info',
      bg: 'linear-gradient(145deg, #0284c7, #0369a1)',
    },
    {
      id: 'stock',
      label: 'Quick Buy',
      bg: 'linear-gradient(145deg, #6366f1, #4338ca)',
      badge: lowStockParts.length > 0 ? `${lowStockParts.length}` : undefined,
    },
    {
      id: 'pricing',
      label: 'Prices',
      bg: 'linear-gradient(145deg, #ec4899, #be185d)',
    },
    {
      id: 'staff',
      label: 'Staff & Ops',
      bg: 'linear-gradient(145deg, #14b8a6, #0f766e)',
    },
    {
      id: 'showroom',
      label: 'Showroom i8',
      bg: 'linear-gradient(145deg, #334155, #0f172a)',
    },
    {
      id: 'alerts',
      label: 'Alerts',
      bg: 'linear-gradient(145deg, #ef4444, #b91c1c)',
      badge: lowStockParts.length + (wholesaleOrders.length > 0 ? 1 : 0) || undefined,
    },
  ];

  const xpIntoLevel = gameState.xp % 200;

  return (
    <div
      id="phone-overlay"
      className="phone-overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Handheld Smartphone"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="phone-hand-stage">
        {/* Titanium Flagship Phone Hardware Frame */}
        <div className="phone-chassis">
          {/* Side physical hardware buttons */}
          <span className="hw-btn hw-vol-up" aria-hidden="true" />
          <span className="hw-btn hw-vol-dn" aria-hidden="true" />
          <button
            type="button"
            className="hw-btn hw-power"
            title="Lock / Pocket Phone (P)"
            aria-label="Pocket Phone"
            onClick={onClose}
          />

          <div className="phone-screen">
            {/* Top Status Bar + Dynamic Island */}
            <div className="phone-statusbar">
              <span className="tabular-nums font-bold text-[12px] text-slate-100">
                {hrs}:{mins}
              </span>
              <div className="phone-dynamic-island">
                <span className="di-cam" />
                <span className="di-label">
                  {activeBoostMult > 1 ? `AD ${activeBoostMult.toFixed(1)}x` : `DAY ${gameState.day}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                <span>5G</span>
                <span className="phone-battery">
                  <span className="phone-battery-fill" />
                </span>
              </div>
            </div>

            {/* In-App Top Header Bar */}
            <div className="phone-appbar">
              {activeApp !== 'home' ? (
                <button
                  type="button"
                  className="phone-back-btn"
                  onClick={() => setActiveApp('home')}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M15 18L9 12L15 6"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Home</span>
                </button>
              ) : (
                <div className="flex flex-col">
                  <span className="text-[13px] font-extrabold text-white tracking-tight leading-none">
                    {appMeta[activeApp].title}
                  </span>
                  <span className="text-[10.5px] text-slate-400 mt-0.5">
                    {appMeta[activeApp].subtitle}
                  </span>
                </div>
              )}

              {activeApp !== 'home' && (
                <div className="text-center min-w-0">
                  <div className="text-[13px] font-bold text-white truncate">
                    {appMeta[activeApp].title}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {appMeta[activeApp].subtitle}
                  </div>
                </div>
              )}

              <button
                type="button"
                className="phone-pocket-btn"
                onClick={onClose}
                title="Phone jeb mein rakhein (P)"
              >
                Pocket
              </button>
            </div>

            {/* Scrollable Screen Body */}
            <div className={`phone-content ${activeApp === 'map' ? 'phone-content-map' : ''}`}>
              {activeApp === 'home' && (
                <div className="flex flex-col gap-3">
                  {/* Live Store Summary Widget */}
                  <div className="phone-widget-hero">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-sky-200/90 font-medium">
                          Purza Point Cash Balance
                        </div>
                        <div className="text-[22px] font-extrabold text-white tabular-nums leading-tight mt-0.5">
                          {fmtPKR(gameState.cash)}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-[11px] text-emerald-300 font-semibold">
                          Sales {fmtPKR(gameState.todaySales)}
                        </div>
                        <div className="text-[10.5px] text-slate-300 mt-0.5">
                          {cctv.customerCount} Inside · {gameState.rating.toFixed(1)} Star
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 mt-3">
                      <button
                        type="button"
                        className="phone-quick-btn bg-emerald-500 text-slate-950 font-bold"
                        onClick={() => setActiveApp('map')}
                      >
                        {truckActive ? `GPS ${truckTelemetry.speedKmh}km/h` : 'Truck GPS'}
                      </button>
                      <button
                        type="button"
                        className="phone-quick-btn bg-amber-500 text-slate-950 font-bold"
                        onClick={() => {
                          if (truckActive) {
                            setActiveApp('map');
                          } else {
                            engine?.dispatchDeliveryTruck();
                          }
                        }}
                      >
                        {truckActive ? 'Live Route' : `Ship (${readyOrders.length})`}
                      </button>
                      <button
                        type="button"
                        className="phone-quick-btn bg-slate-800 text-slate-100 border border-slate-600 font-semibold"
                        onClick={() => setActiveApp('details')}
                      >
                        Store Info
                      </button>
                    </div>
                  </div>

                  {/* Compact Live TAM 80 Truck GPS Tracker Card */}
                  <button
                    type="button"
                    onClick={() => setActiveApp('map')}
                    className="phone-card w-full text-left flex items-center justify-between gap-2 hover:border-emerald-500/60 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-white">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            truckActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                          }`}
                        />
                        <span>TAM 80 Flatbed</span>
                        <span className="text-slate-400 font-semibold tabular-nums">
                          · {truckTelemetry.loadedBoxes}/8 Boxes
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-400 truncate mt-0.5 tabular-nums">
                        {truckActive
                          ? `${truckTelemetry.destinationName} · ${truckTelemetry.speedKmh} km/h · ETA ${truckTelemetry.etaSec}s`
                          : 'Loading Dock par tayyar · Real GTA GPS Map kholein'}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-400 shrink-0">
                      Map →
                    </span>
                  </button>

                  {/* Iconic App Grid */}
                  <div className="phone-icon-grid">
                    {launcherApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        className="phone-app-tile"
                        onClick={() => setActiveApp(app.id)}
                      >
                        <div className="phone-app-squircle" style={{ background: app.bg }}>
                          {renderAppIcon(app.id)}
                          {app.badge !== undefined && (
                            <span className="phone-app-badge">{app.badge}</span>
                          )}
                        </div>
                        <span className="phone-app-label">{app.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Active Marketing Banner / Delivery Tracker */}
                  {gameState.activeCampaigns.length > 0 && (
                    <div className="phone-card">
                      <div className="flex items-center justify-between text-[11.5px] font-bold text-amber-300">
                        <span>Live Marketing Campaigns</span>
                        <span className="tabular-nums">{activeBoostMult.toFixed(1)}x Footfall</span>
                      </div>
                      <div className="mt-1.5 flex flex-col gap-1.5">
                        {gameState.activeCampaigns.map((camp) => (
                          <div key={camp.id} className="text-[11px] text-slate-200">
                            <div className="flex justify-between tabular-nums">
                              <span className="truncate font-semibold">{camp.name}</span>
                              <span className="text-amber-300 shrink-0 ml-2">
                                {Math.ceil(camp.remainingSec)}s left
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                              <div
                                className="h-full bg-amber-400 rounded-full"
                                style={{
                                  width: `${Math.min(100, (camp.remainingSec / Math.max(1, camp.totalSec)) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {wholesaleOrders.length > 0 && (
                    <div className="phone-card">
                      <div className="flex items-center justify-between text-[11.5px] font-semibold text-emerald-300">
                        <span>Rider En Route ({wholesaleOrders[0].id})</span>
                        <span className="tabular-nums">
                          {Math.max(1, Math.ceil(wholesaleOrders[0].eta))}s
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        Delivery bay par boxes utarne wale hain
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeApp === 'map' && (
                <GtaCargoMap
                  truck={truckTelemetry}
                  player={playerPose}
                  pendingCount={pendingOrders.length}
                  readyCount={readyOrders.length}
                  onPackAll={() => engine?.packAllMarketingOrders()}
                  onDispatch={() => engine?.dispatchDeliveryTruck()}
                />
              )}

              {activeApp === 'marketing' && (
                <div className="flex flex-col gap-2.5">
                  <div className="phone-card">
                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-400">Ad Reach</div>
                        <div className="text-[14px] font-extrabold text-white">
                          {gameState.marketingReachTotal.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Footfall Boost</div>
                        <div className="text-[14px] font-extrabold text-amber-400">
                          {activeBoostMult.toFixed(1)}x
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Active Ads</div>
                        <div className="text-[14px] font-extrabold text-emerald-400">
                          {gameState.activeCampaigns.length}
                        </div>
                      </div>
                    </div>
                  </div>

                  {gameState.activeCampaigns.length > 0 && (
                    <div className="phone-card">
                      <div className="text-[11.5px] font-bold text-amber-300 mb-1.5">
                        Running Campaigns
                      </div>
                      <div className="flex flex-col gap-2">
                        {gameState.activeCampaigns.map((c) => (
                          <div key={c.id} className="text-[11px]">
                            <div className="flex justify-between font-semibold text-slate-100 tabular-nums">
                              <span>{c.name}</span>
                              <span className="text-amber-300">{Math.ceil(c.remainingSec)}s</span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {c.channel} · +{c.ordersGenerated} Online Orders
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-[11.5px] font-bold text-slate-300 px-0.5">
                    Launch Marketing Campaign
                  </div>
                  {MARKETING_PRESETS.map((preset) => {
                    const isRunning = gameState.activeCampaigns.some((c) => c.id === preset.id);
                    const canAfford = gameState.cash >= preset.cost;
                    return (
                      <div key={preset.id} className="phone-card flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-bold text-white">
                              {preset.name}
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              {preset.channel} · {preset.durationSec}s · {preset.multiplier}x Crowd
                            </div>
                          </div>
                          <div className="text-[12px] font-extrabold text-emerald-400 tabular-nums shrink-0">
                            {fmtPKR(preset.cost)}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-300 leading-snug">
                          {preset.summary} (+{preset.instantOrders} instant orders)
                        </div>
                        <button
                          type="button"
                          disabled={isRunning || !canAfford}
                          onClick={() => engine?.launchMarketingCampaign(preset.id)}
                          className={`phone-action-btn ${
                            isRunning
                              ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-600/50'
                              : canAfford
                                ? 'bg-amber-500 text-slate-950 font-bold hover:bg-amber-400'
                                : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isRunning
                            ? 'Campaign Live Now'
                            : canAfford
                              ? `Start Campaign · ${fmtPKR(preset.cost)}`
                              : 'Cash Kam Hai'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeApp === 'orders' && (
                <div className="flex flex-col gap-2.5">
                  {/* Truck Dispatch Card */}
                  <div className="phone-card">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-bold text-white">
                          Online Orders Fleet
                        </div>
                        <div className="text-[10.5px] text-slate-400 tabular-nums">
                          {readyOrders.length} Ready · {pendingOrders.length} Pending ·{' '}
                          {truckActive ? `Truck ${truckPhase}` : 'Truck Docked'}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <button
                        type="button"
                        disabled={pendingOrders.length === 0}
                        onClick={() => engine?.packAllMarketingOrders()}
                        className="phone-action-btn bg-sky-600 text-white font-semibold disabled:opacity-40"
                      >
                        Pack All ({pendingOrders.length})
                      </button>
                      <button
                        type="button"
                        disabled={truckActive || marketingOrders.length === 0}
                        onClick={() => engine?.dispatchDeliveryTruck()}
                        className="phone-action-btn bg-emerald-500 text-slate-950 font-bold disabled:opacity-40"
                      >
                        {truckActive ? 'Truck En Route' : 'Dispatch Truck'}
                      </button>
                    </div>
                  </div>

                  {/* Filter Segmented Control */}
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                    {(['all', 'ready', 'pending'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setOrderFilter(f)}
                        className={`h-8 rounded-lg text-[11px] font-bold capitalize transition-colors ${
                          orderFilter === f
                            ? 'bg-slate-100 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {f} (
                        {f === 'all'
                          ? marketingOrders.length
                          : f === 'ready'
                            ? readyOrders.length
                            : pendingOrders.length}
                        )
                      </button>
                    ))}
                  </div>

                  {/* Orders List */}
                  <div className="flex flex-col gap-2">
                    {filteredOrders.map((ord) => {
                      const custName = ord.customer?.name || 'Online Buyer';
                      const avatarSrc =
                        ord.customer?.avatarUrl ||
                        'https://randomuser.me/api/portraits/men/11.jpg';
                      return (
                      <div key={ord.id} className="phone-card flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-slate-600/80 flex items-center justify-center text-[11px] font-bold text-white"
                              style={{ background: ord.customer?.avatarBg || '#1e3a8a' }}
                            >
                              <img
                                src={avatarSrc}
                                alt={custName}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="w-full h-full object-cover block"
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  img.style.display = 'none';
                                  if (img.parentElement) {
                                    img.parentElement.textContent = custName
                                      .split(' ')
                                      .map((w) => w[0])
                                      .slice(0, 2)
                                      .join('')
                                      .toUpperCase();
                                  }
                                }}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[12px] font-bold text-white truncate">
                                {custName}
                              </div>
                              <div className="text-[10.5px] text-slate-400 tabular-nums truncate">
                                {ord.id} · {ord.customer?.city || 'Lahore'} · {ord.status}
                              </div>
                            </div>
                          </div>
                          <div className="text-[12px] font-extrabold text-emerald-400 tabular-nums shrink-0">
                            {fmtPKR(ord.total)}
                          </div>
                        </div>

                        <div className="text-[10.5px] text-slate-300">
                          {ord.items
                            .map((it) => `${it.qty}x ${PARTS_BY_ID[it.partId]?.name || it.partId}`)
                            .join(', ')}
                        </div>

                        {ord.status === 'Pending Online Order' && (
                          <button
                            type="button"
                            onClick={() => engine?.packMarketingOrder(ord.id)}
                            className="phone-action-btn bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                          >
                            Mark Ready to Load
                          </button>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeApp === 'details' && (
                <div className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="phone-card">
                      <div className="text-[10px] text-slate-400">Cash Balance</div>
                      <div className="text-[15px] font-extrabold text-emerald-400 tabular-nums mt-0.5">
                        {fmtPKR(gameState.cash)}
                      </div>
                    </div>
                    <div className="phone-card">
                      <div className="text-[10px] text-slate-400">Today Revenue</div>
                      <div className="text-[15px] font-extrabold text-white tabular-nums mt-0.5">
                        {fmtPKR(gameState.todaySales)}
                      </div>
                    </div>
                    <div className="phone-card">
                      <div className="text-[10px] text-slate-400">Net Profit</div>
                      <div className="text-[15px] font-extrabold text-amber-400 tabular-nums mt-0.5">
                        {fmtPKR(gameState.todayProfit)}
                      </div>
                    </div>
                    <div className="phone-card">
                      <div className="text-[10px] text-slate-400">Served / Lost</div>
                      <div className="text-[15px] font-extrabold text-sky-300 tabular-nums mt-0.5">
                        {gameState.todayCustomers} / {gameState.todayLost}
                      </div>
                    </div>
                  </div>

                  <div className="phone-card">
                    <div className="flex items-center justify-between text-[12px] font-bold text-white tabular-nums">
                      <span>Store Level {gameState.level}</span>
                      <span className="text-amber-300">{gameState.rating.toFixed(1)} / 5.0</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full bg-sky-400 rounded-full"
                        style={{ width: `${(xpIntoLevel / 200) * 100}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10.5px] text-slate-400 mt-1.5 tabular-nums">
                      <span>XP: {gameState.xp}</span>
                      <span>Stock: {totalUnits} units ({fmtPKR(inventoryValue)})</span>
                    </div>
                  </div>

                  <div className="phone-card">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[12px] font-bold text-white">
                        Shelf Stock Overview
                      </span>
                      <span className="text-[10.5px] text-amber-300 tabular-nums">
                        {lowStockParts.length} Low
                      </span>
                    </div>
                    <div className="flex flex-col divide-y divide-slate-800">
                      {PARTS_CATALOG.map((p) => {
                        const qty = gameState.stock[p.id] || 0;
                        const pr = gameState.prices[p.id] || p.sell;
                        return (
                          <div
                            key={p.id}
                            className="py-1.5 flex items-center justify-between text-[11px] tabular-nums"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 truncate">
                                {p.name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {p.cat} · {fmtPKR(pr)}
                              </div>
                            </div>
                            <span
                              className={`font-extrabold ${
                                qty === 0
                                  ? 'text-red-400'
                                  : qty <= 2
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                              }`}
                            >
                              {qty}/{p.maxStock}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeApp === 'stock' && (
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => engine?.restockLowItemsAuto()}
                    className="phone-action-btn bg-amber-500 text-slate-950 font-bold"
                  >
                    1-Tap Order Low Stock ({lowStockParts.length} Items)
                  </button>

                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Purza search karein..."
                    className="phone-input"
                  />

                  <div className="flex flex-col gap-2">
                    {filteredParts.map((part) => {
                      const qty = gameState.stock[part.id] || 0;
                      const boxCost = part.wholesale * part.boxQty;
                      return (
                        <div key={part.id} className="phone-card flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[12px] font-bold text-white truncate">
                              {part.name}
                            </div>
                            <div className="text-[10.5px] text-slate-400 tabular-nums">
                              Shelf: {qty} · Box ({part.boxQty}x): {fmtPKR(boxCost)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={gameState.cash < boxCost}
                            onClick={() => engine?.buyInstantBox(part.id)}
                            className="px-3 h-9 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-bold shrink-0 disabled:opacity-40"
                          >
                            Order Box
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeApp === 'pricing' && (
                <div className="flex flex-col gap-2">
                  {PARTS_CATALOG.map((part) => {
                    const price = gameState.prices[part.id] || part.sell;
                    const margin = price - part.wholesale;
                    const tooHigh = price > part.sell * 1.4;
                    return (
                      <div key={part.id} className="phone-card flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[12px] font-bold text-white">{part.name}</div>
                            <div className="text-[10.5px] text-slate-400 tabular-nums">
                              Cost {fmtPKR(part.wholesale)} · Profit {fmtPKR(margin)}
                              {tooHigh ? ' · High Price!' : ''}
                            </div>
                          </div>
                          <div
                            className={`text-[13px] font-extrabold tabular-nums ${
                              tooHigh ? 'text-amber-400' : 'text-emerald-400'
                            }`}
                          >
                            {fmtPKR(price)}
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => engine?.stepPartPrice(part.id, -100)}
                            className="phone-action-btn bg-slate-800 text-slate-100 border border-slate-700"
                          >
                            -100
                          </button>
                          <button
                            type="button"
                            onClick={() => engine?.setPartPrice(part.id, part.sell)}
                            className="phone-action-btn bg-slate-800 text-sky-300 border border-slate-700"
                          >
                            MRP
                          </button>
                          <button
                            type="button"
                            onClick={() => engine?.stepPartPrice(part.id, 100)}
                            className="phone-action-btn bg-slate-800 text-slate-100 border border-slate-700"
                          >
                            +100
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeApp === 'staff' && (
                <div className="flex flex-col gap-2.5">
                  <div className="phone-card flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-white">Auto Cashier</div>
                      <div className="text-[10.5px] text-slate-400">
                        Counter par khud bill & packing karega
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engine?.toggleAutoCashier()}
                      className={`px-3 h-9 rounded-lg text-[11px] font-bold ${
                        gameState.autoCashier
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {gameState.autoCashier ? 'Active' : 'Off'}
                    </button>
                  </div>

                  <div className="phone-card flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-white">Auto Shelf Worker</div>
                      <div className="text-[10.5px] text-slate-400">
                        Bahar se boxes utha kar shelf bharega
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engine?.toggleAutoWorker()}
                      className={`px-3 h-9 rounded-lg text-[11px] font-bold ${
                        gameState.autoWorker
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {gameState.autoWorker ? 'Active' : 'Off'}
                    </button>
                  </div>

                  <div className="phone-card flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-white">Sound Effects</div>
                      <div className="text-[10.5px] text-slate-400">
                        Cashier beep, horn & store audio
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engine?.toggleMute()}
                      className={`px-3 h-9 rounded-lg text-[11px] font-bold ${
                        !isMuted
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {isMuted ? 'Muted' : 'Sound On'}
                    </button>
                  </div>

                  <div className="phone-card flex flex-col gap-2">
                    <div className="text-[12.5px] font-bold text-white">Store Schedule & Position</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => engine?.nextDay()}
                        className="phone-action-btn bg-amber-500 text-slate-950 font-bold"
                      >
                        Next Day
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          engine?.resetPlayerPosition();
                          onClose();
                        }}
                        className="phone-action-btn bg-slate-800 text-slate-100 border border-slate-700"
                      >
                        Teleport Door
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeApp === 'showroom' && (
                <div className="flex flex-col gap-2.5">
                  <div className="phone-card">
                    <div className="text-[12.5px] font-bold text-white">
                      BMW i8 Rotating Turntables
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Showroom ke andar dono i8 display plates ki speed control karein
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 mt-3">
                      {[
                        { label: 'Pause', val: 0 },
                        { label: '0.5x', val: 0.5 },
                        { label: '1.0x', val: 1 },
                        { label: '2.0x', val: 2 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => engine?.setTurntableSpeed(opt.val)}
                          className={`h-10 rounded-lg text-[11px] font-bold ${
                            Math.abs((gameState.turntableSpeedMult ?? 1) - opt.val) < 0.08
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-200 border border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="phone-card flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-white">
                        Showroom Spotlights
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        BMW i8 cars par high-intensity showcase lights
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engine?.toggleShowroomLights()}
                      className={`px-3 h-9 rounded-lg text-[11px] font-bold ${
                        gameState.showroomLightsBoost
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {gameState.showroomLightsBoost ? 'Bright ON' : 'Ambient'}
                    </button>
                  </div>
                </div>
              )}

              {activeApp === 'alerts' && (
                <div className="flex flex-col gap-2">
                  {lowStockParts.length > 0 ? (
                    <div className="phone-card">
                      <div className="text-[12px] font-bold text-amber-400">
                        Low Stock Alert ({lowStockParts.length} Parts)
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1">
                        {lowStockParts.map((p) => `${p.name} (${gameState.stock[p.id] || 0})`).join(', ')}
                      </div>
                      <button
                        type="button"
                        onClick={() => engine?.restockLowItemsAuto()}
                        className="phone-action-btn bg-amber-500 text-slate-950 font-bold mt-2"
                      >
                        Order Missing Stock Now
                      </button>
                    </div>
                  ) : (
                    <div className="phone-card">
                      <div className="text-[12px] font-bold text-emerald-400">
                        Shelves Fully Stocked
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Tamam 16 purzon ka stock acha hai.
                      </div>
                    </div>
                  )}

                  <div className="phone-card">
                    <div className="text-[12px] font-bold text-white">
                      Active Shoppers Inside: {cctv.customerCount}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      Marketing Multiplier: {activeBoostMult.toFixed(1)}x · Ready Online Orders:{' '}
                      {readyOrders.length}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Thumb Reach Dock */}
            <div className="phone-dock">
              <button
                type="button"
                className={`phone-dock-btn ${activeApp === 'home' ? 'active' : ''}`}
                onClick={() => setActiveApp('home')}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M3 10.5L12 3L21 10.5V20C21 20.6 20.6 21 20 21H4C3.4 21 3 20.6 3 20V10.5Z"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
                <span>Home</span>
              </button>
              <button
                type="button"
                className={`phone-dock-btn ${activeApp === 'map' ? 'active' : ''}`}
                onClick={() => setActiveApp('map')}
              >
                {renderAppIcon('map')}
                <span>GPS Map</span>
              </button>
              <button
                type="button"
                className={`phone-dock-btn ${activeApp === 'orders' ? 'active' : ''}`}
                onClick={() => setActiveApp('orders')}
              >
                {renderAppIcon('orders')}
                <span>Orders</span>
              </button>
              <button
                type="button"
                className={`phone-dock-btn ${activeApp === 'marketing' ? 'active' : ''}`}
                onClick={() => setActiveApp('marketing')}
              >
                {renderAppIcon('marketing')}
                <span>Ads</span>
              </button>
            </div>

            <div className="phone-home-bar" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};
