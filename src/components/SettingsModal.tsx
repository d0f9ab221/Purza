import React from 'react';
import type { PurzaEngine } from '../game/engine/PurzaEngine';
import type { GameSnapshot, QualityPreset } from '../types/game';

interface SettingsModalProps {
  open: boolean;
  snapshot: GameSnapshot;
  engine: PurzaEngine | null;
  onClose: () => void;
  onOpenGLBStudio: () => void;
  onReverifyAssets: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  snapshot,
  engine,
  onClose,
  onOpenGLBStudio,
  onReverifyAssets,
}) => {
  const { quality, sensitivity, gameState } = snapshot;

  return (
    <div id="settings-modal" className={`modal-backdrop ${open ? 'open' : ''}`}>
      <div className="modal-box">
        <div className="modal-header">
          <span>PurzaBazaar Settings & Staff</span>
          <button className="icon-btn" id="btn-close-settings" type="button" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="setting-row">
          <span>Graphics Quality</span>
          <div className="seg-group">
            {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
              <button
                key={q}
                type="button"
                className={`seg-btn ${quality === q ? 'active' : ''}`}
                onClick={() => engine?.applyQuality(q)}
              >
                {q === 'low' ? 'Low' : q === 'medium' ? 'HD 60FPS' : 'Ultra'}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span>
            Look Sensitivity <strong id="sens-val">{sensitivity.toFixed(1)}x</strong>
          </span>
          <input
            id="sens-slider"
            type="range"
            min={0.4}
            max={2.2}
            step={0.1}
            value={sensitivity}
            onChange={(e) => engine?.setSensitivity(parseFloat(e.target.value))}
          />
        </div>

        <div className="setting-row">
          <span>Dukaan Staff</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="secondary-btn"
              id="btn-toggle-cashier"
              style={{ flex: 1, height: 34, fontSize: 11.5 }}
              onClick={() => engine?.toggleAutoCashier()}
            >
              Auto Cashier: {gameState.autoCashier ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              id="btn-toggle-worker"
              style={{ flex: 1, height: 34, fontSize: 11.5 }}
              onClick={() => engine?.toggleAutoWorker()}
            >
              Auto Worker: {gameState.autoWorker ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span>3D Assets & Game Data</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="secondary-btn"
              id="btn-open-glb-manager"
              style={{ flex: 1, height: 34, fontSize: 11.5 }}
              onClick={onOpenGLBStudio}
            >
              GLB & Customers Studio
            </button>
            <button
              type="button"
              className="secondary-btn"
              style={{ flex: 1, height: 34, fontSize: 11.5 }}
              onClick={onReverifyAssets}
            >
              Re-verify Model Pack
            </button>
          </div>
        </div>

        <div className="setting-row" style={{ flexDirection: 'row', gap: 6 }}>
          <button
            type="button"
            className="secondary-btn"
            id="btn-next-day"
            style={{ flex: 1, height: 34, fontSize: 11.5 }}
            onClick={() => {
              engine?.nextDay();
              onClose();
            }}
          >
            Next Day
          </button>
          <button
            type="button"
            className="secondary-btn"
            id="btn-replay-tutorial"
            style={{ flex: 1, height: 34, fontSize: 11.5 }}
            onClick={() => {
              engine?.restartTutorial();
              onClose();
            }}
          >
            Replay Guide
          </button>
          <button
            type="button"
            className="secondary-btn"
            id="btn-reset-pos"
            style={{ flex: 1, height: 34, fontSize: 11.5 }}
            onClick={() => {
              engine?.resetPlayerPosition();
              onClose();
            }}
          >
            Reset Pos
          </button>
          <button
            type="button"
            className="secondary-btn"
            id="btn-reset-save"
            style={{ flex: 1, height: 34, fontSize: 11.5, borderColor: '#ef4444' }}
            onClick={() => {
              engine?.resetGameSave();
              onClose();
            }}
          >
            Reset Save
          </button>
        </div>
      </div>
    </div>
  );
};
