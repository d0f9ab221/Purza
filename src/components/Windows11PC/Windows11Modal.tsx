import React, { useRef, useState } from 'react';
import { W11_APPS, fmtPKR } from '../../data/catalog';
import type { PurzaEngine } from '../../game/engine/PurzaEngine';
import type { GameSnapshot, W11AppId } from '../../types/game';
import { PurzaShopTabs } from './PurzaShopTabs';
import { W11FlagIcon, W11Icon } from './W11Icons';

interface Windows11ModalProps {
  open: boolean;
  activeTab: W11AppId;
  snapshot: GameSnapshot;
  engine: PurzaEngine | null;
  onSelectTab: (tab: W11AppId) => void;
  onClose: () => void;
  onPickGLBFile: (modelId: string) => void;
}

const DESKTOP_SHORTCUTS: Array<{
  app: W11AppId;
  bg: string;
  icon: string;
  label: string;
}> = [
  { app: 'home', bg: 'linear-gradient(135deg,#059669,#10b981)', icon: 'store', label: 'PurzaShop Portal' },
  { app: 'catalog', bg: 'linear-gradient(135deg,#d97706,#f59e0b)', icon: 'crate', label: 'Buy Stock' },
  { app: 'orders', bg: 'linear-gradient(135deg,#2563eb,#3b82f6)', icon: 'delivery', label: 'Online & Truck' },
  { app: 'cctv', bg: 'linear-gradient(135deg,#334155,#475569)', icon: 'cctv', label: 'Store CCTV' },
  { app: 'staff', bg: 'linear-gradient(135deg,#0f766e,#14b8a6)', icon: 'staff', label: 'Auto Staff' },
  { app: 'calc', bg: 'linear-gradient(135deg,#0284c7,#38bdf8)', icon: 'calc', label: 'Calculator' },
  { app: 'notepad', bg: 'linear-gradient(135deg,#4f46e5,#6366f1)', icon: 'notes', label: 'Store Notes' },
  { app: 'glb', bg: 'linear-gradient(135deg,#7c3aed,#a855f7)', icon: 'cube3d', label: '3D Studio' },
];

const START_MENU_ITEMS: Array<{
  app: W11AppId;
  bg: string;
  icon: string;
  label: string;
}> = [
  { app: 'home', bg: '#059669', icon: 'store', label: 'PurzaShop B2B' },
  { app: 'catalog', bg: '#d97706', icon: 'crate', label: 'Buy Stock' },
  { app: 'cart', bg: '#0d9488', icon: 'cart', label: 'Order Cart' },
  { app: 'orders', bg: '#2563eb', icon: 'delivery', label: 'Online Fleet' },
  { app: 'pricing', bg: '#db2777', icon: 'tag', label: 'Pricing' },
  { app: 'analytics', bg: '#4f46e5', icon: 'chart', label: 'Analytics' },
  { app: 'glb', bg: '#7c3aed', icon: 'cube3d', label: '3D GLB Studio' },
  { app: 'cctv', bg: '#334155', icon: 'cctv', label: 'CCTV Cam' },
  { app: 'calc', bg: '#0284c7', icon: 'calc', label: 'Calculator' },
];

const SIDEBAR_ITEMS: Array<{ tab: W11AppId; icon: string; label: string; isCart?: boolean }> = [
  { tab: 'home', icon: 'home', label: 'Dashboard' },
  { tab: 'catalog', icon: 'crate', label: 'Buy Stock' },
  { tab: 'cart', icon: 'cart', label: 'Order Cart', isCart: true },
  { tab: 'orders', icon: 'delivery', label: 'Online & Truck' },
  { tab: 'pricing', icon: 'tag', label: 'Set Prices' },
  { tab: 'analytics', icon: 'chart', label: 'Profit & Stats' },
  { tab: 'glb', icon: 'cube3d', label: '3D GLB Studio' },
];

export const Windows11Modal: React.FC<Windows11ModalProps> = ({
  open,
  activeTab,
  snapshot,
  engine,
  onSelectTab,
  onClose,
  onPickGLBFile,
}) => {
  const [winMinimized, setWinMinimized] = useState(false);
  const [winMaximized, setWinMaximized] = useState(false);
  const [winClosed, setWinClosed] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [startFilter, setStartFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const shMainRef = useRef<HTMLDivElement | null>(null);

  const meta = W11_APPS[activeTab] || W11_APPS.home;
  const isCCTVLiveMode = open && activeTab === 'cctv' && !winMinimized && !winClosed;

  const { gameState, pcCart, wholesaleOrders } = snapshot;
  const cartQty = pcCart.reduce((s, c) => s + c.qty, 0);
  const hrs = String(Math.floor(gameState.dayTime / 60)).padStart(2, '0');
  const mins = String(Math.floor(gameState.dayTime % 60)).padStart(2, '0');

  const launchApp = (app: W11AppId) => {
    setStartOpen(false);
    setWinMinimized(false);
    setWinClosed(false);
    onSelectTab(app);
  };

  const toggleTaskbarGroup = (tbKey: string, defaultApp: W11AppId) => {
    setStartOpen(false);
    const sameGroup = !winClosed && meta.tb === tbKey;
    if (sameGroup) {
      setWinMinimized((m) => !m);
    } else {
      launchApp(defaultApp);
    }
  };

  const filteredStartItems = START_MENU_ITEMS.filter(
    (it) =>
      !startFilter.trim() || it.label.toLowerCase().includes(startFilter.trim().toLowerCase())
  );

  return (
    <div id="pc-modal" className={`modal-backdrop ${open ? 'open' : ''} ${isCCTVLiveMode ? 'cctv-live-mode' : ''}`}>
      <div id="pc-window">
        <div
          id="w11-desktop"
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.id === 'w11-desktop') setStartOpen(false);
          }}
        >
          {/* Desktop Shortcut Icons */}
          <div className="w11-desktop-icons">
            {DESKTOP_SHORTCUTS.map((sc) => (
              <button
                key={sc.app}
                type="button"
                className={`w11-desk-icon ${activeTab === sc.app && !winMinimized && !winClosed ? 'active' : ''}`}
                onClick={() => launchApp(sc.app)}
              >
                <div className="w11-desk-glyph" style={{ background: sc.bg }}>
                  <W11Icon name={sc.icon} size={20} />
                </div>
                <span className="w11-desk-label">{sc.label}</span>
              </button>
            ))}
          </div>

          {/* Active Windows 11 App Window */}
          {!winClosed && (
            <div
              id="w11-app-window"
              className={`${winMinimized ? 'minimized' : ''} ${winMaximized ? 'maximized' : ''}`}
            >
              <div className="w11-titlebar">
                <div className="w11-title-left">
                  <span id="w11-win-icon">
                    <W11Icon name={meta.icon} size={15} />
                  </span>
                  <span className="w11-title-text" id="w11-win-title">
                    {meta.title}
                  </span>
                </div>
                <div className="w11-win-ctrls">
                  <button
                    className="w11-win-btn"
                    type="button"
                    title="Minimize"
                    onClick={() => setWinMinimized(true)}
                  >
                    &#x2014;
                  </button>
                  <button
                    className="w11-win-btn"
                    type="button"
                    title="Maximize"
                    onClick={() => setWinMaximized((m) => !m)}
                  >
                    &#x25A1;
                  </button>
                  <button
                    className="w11-win-btn close"
                    type="button"
                    title="Close App"
                    onClick={() => {
                      setWinClosed(true);
                      engine?.setCCTVDomElements(null, null);
                    }}
                  >
                    &#x2715;
                  </button>
                </div>
              </div>

              <div id="w11-app-body">
                <div className="b2b-shell">
                  {meta.b2b && (
                    <div className="b2b-topbar" id="b2b-topbar">
                      <div className="b2b-brand">PurzaShop Wholesale</div>
                      <div className="b2b-search-wrap">
                        <input
                          id="pc-search-input"
                          className="b2b-search-input"
                          type="text"
                          placeholder="Search parts (e.g. Tyre, Engine, Brake)..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </div>
                      <div className="b2b-top-actions">
                        <span className="b2b-wallet" id="pc-wallet-top">
                          {fmtPKR(gameState.cash)}
                        </span>
                        <span
                          id="pc-rider-badge"
                          style={{ fontSize: 11, color: '#0369a1', fontWeight: 700 }}
                        >
                          {wholesaleOrders.length > 0
                            ? `${wholesaleOrders.length} Rider Active`
                            : 'Ready'}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="sh-body">
                    {meta.b2b && (
                      <div className="sh-sidebar" id="pc-sidebar">
                        {SIDEBAR_ITEMS.map((item) => (
                          <button
                            key={item.tab}
                            type="button"
                            className={`sh-nav-btn ${activeTab === item.tab ? 'active' : ''}`}
                            onClick={() => launchApp(item.tab)}
                          >
                            <span className="sh-nav-label">
                              <W11Icon name={item.icon} size={15} /> {item.label}
                            </span>
                            {item.isCart && (
                              <span className="sh-pill" id="cart-count-pill">
                                {cartQty}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="sh-main" id="pc-main-content" ref={shMainRef}>
                      <PurzaShopTabs
                        activeTab={activeTab}
                        searchQuery={searchQuery}
                        snapshot={snapshot}
                        engine={engine}
                        clipHostRef={shMainRef}
                        onNavigateTab={launchApp}
                        onSearchChange={setSearchQuery}
                        onPickGLBFile={onPickGLBFile}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Windows 11 Start Menu */}
          <div id="w11-start-menu" className={startOpen ? 'open' : ''}>
            <div className="w11-start-search">
              <input
                type="text"
                id="w11-start-search-input"
                placeholder="Type here to search Purza Point apps..."
                value={startFilter}
                onChange={(e) => setStartFilter(e.target.value)}
              />
            </div>
            <div className="w11-start-grid">
              {filteredStartItems.map((it) => (
                <button
                  key={it.app}
                  type="button"
                  className="w11-start-item"
                  onClick={() => launchApp(it.app)}
                >
                  <span className="w11-start-badge" style={{ background: it.bg }}>
                    <W11Icon name={it.icon} size={17} />
                  </span>
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
            <div className="w11-start-footer">
              <span>Purza Point Admin • Level {gameState.level}</span>
              <button
                type="button"
                className="w11-power-btn"
                onClick={() => {
                  setStartOpen(false);
                  onClose();
                }}
              >
                <W11Icon name="power" size={13} /> Return to Store
              </button>
            </div>
          </div>
        </div>

        {/* Windows 11 Taskbar */}
        <div id="w11-taskbar">
          <div className="w11-tb-left">
            <W11Icon name="bolt" size={13} />
            <span id="w11-tb-cash">{fmtPKR(gameState.cash)}</span>
          </div>

          <div className="w11-tb-center">
            <button
              type="button"
              className={`w11-tb-btn ${startOpen ? 'active' : ''}`}
              title="Start"
              onClick={() => setStartOpen((s) => !s)}
            >
              <W11FlagIcon size={16} />
            </button>

            {[
              { tb: 'home', app: 'home' as W11AppId, icon: 'store', label: 'PurzaShop' },
              { tb: 'cctv', app: 'cctv' as W11AppId, icon: 'cctv', label: 'CCTV' },
              { tb: 'staff', app: 'staff' as W11AppId, icon: 'staff', label: 'Staff' },
              { tb: 'calc', app: 'calc' as W11AppId, icon: 'calc', label: 'Calc' },
              { tb: 'notepad', app: 'notepad' as W11AppId, icon: 'notes', label: 'Notes' },
              { tb: 'glb', app: 'glb' as W11AppId, icon: 'cube3d', label: '3D GLB' },
            ].map((btn) => {
              const isActive = !winMinimized && !winClosed && meta.tb === btn.tb;
              const isRunning = !winClosed && meta.tb === btn.tb;
              return (
                <button
                  key={btn.tb}
                  type="button"
                  className={`w11-tb-btn ${isRunning ? 'running' : ''} ${isActive ? 'active' : ''}`}
                  onClick={() => toggleTaskbarGroup(btn.tb, btn.app)}
                >
                  <W11Icon name={btn.icon} size={15} /> {btn.label}
                </button>
              );
            })}
          </div>

          <div className="w11-tb-tray">
            <span id="w11-clock">
              Day {gameState.day} • {hrs}:{mins}
            </span>
            <button
              type="button"
              className="w11-power-btn"
              id="btn-close-pc"
              onClick={onClose}
            >
              Exit PC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
