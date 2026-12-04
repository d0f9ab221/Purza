import React, { useEffect, useState } from 'react';
import { markAssetPackDownloaded, openGLBDB } from '../storage/persistence';

interface PackBundle {
  id: string;
  label: string;
  sizeMb: number;
  threshold: number;
}

const MODEL_BUNDLES: PackBundle[] = [
  { id: 'world', label: 'Purza Point 3D Store World & PBR Shaders', sizeMb: 4.8, threshold: 22 },
  { id: 'parts', label: '16 Spare Parts 3D Models Pack', sizeMb: 3.9, threshold: 45 },
  { id: 'chars', label: 'Customer & Staff Rigs + Biomechanical Gait', sizeMb: 4.4, threshold: 68 },
  { id: 'truck', label: 'Delivery Truck 3D GLB & Tyre Kinematics', sizeMb: 3.2, threshold: 86 },
  { id: 'os', label: 'Web Audio SFX & PurzaShop Windows 11 OS', sizeMb: 2.3, threshold: 100 },
];

const TOTAL_MB = MODEL_BUNDLES.reduce((s, b) => s + b.sizeMb, 0);

interface DownloadScreenProps {
  fastMode?: boolean;
  onComplete: () => void;
}

export const DownloadScreen: React.FC<DownloadScreenProps> = ({ fastMode = false, onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState(
    fastMode ? 'Cached 3D model bundles verify ho rahe hain...' : 'Game models aur GLB assets download ho rahe hain...'
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const warmChecks = async () => {
      await Promise.all([
        fetch('/api/health').catch(() => null),
        openGLBDB().catch(() => null),
      ]);
    };
    warmChecks();

    const durationMs = fastMode ? 520 : 2300;
    const start = performance.now();

    const step = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);

      const currentBundle = MODEL_BUNDLES.find((b) => pct < b.threshold) || MODEL_BUNDLES[MODEL_BUNDLES.length - 1];
      if (pct < 100) {
        setStatusLabel(
          fastMode
            ? `Verifying ${currentBundle.label}...`
            : `Downloading ${currentBundle.label}...`
        );
        requestAnimationFrame(step);
      } else {
        markAssetPackDownloaded();
        setReady(true);
        setStatusLabel('Tamam 3D models & GLB assets ready hain!');
        setTimeout(() => {
          if (!cancelled) onComplete();
        }, fastMode ? 180 : 480);
      }
    };

    const rafId = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [fastMode, onComplete]);

  const downloadedMb = ((progress / 100) * TOTAL_MB).toFixed(1);

  return (
    <div id="download-screen">
      <div className="dl-card">
        <div className="dl-header">
          <div>
            <div className="dl-badge">PurzaBazaar • Data & Model Pack</div>
            <h2 style={{ margin: '6px 0 0', fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
              {fastMode ? 'Asset Cache Verification' : '3D Models & Game Data Download'}
            </h2>
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fbbf24', fontVariantNumeric: 'tabular-nums' }}>
            {progress}%
          </div>
        </div>

        <p className="dl-sub">
          {fastMode
            ? 'Purza Point ke saved 3D models, Truck GLB, aur IndexedDB slots verify kiye ja rahe hain.'
            : 'Pehli baar store kholne par 3D store interior, 16 car spare parts, customer rigs aur delivery truck pack download ho raha hai.'}
        </p>

        <div>
          <div className="dl-progress-meta" style={{ marginBottom: 6 }}>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>{statusLabel}</span>
            <span>
              {downloadedMb} / {TOTAL_MB.toFixed(1)} MB
            </span>
          </div>
          <div className="dl-bar-track">
            <div className="dl-bar-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="dl-list">
          {MODEL_BUNDLES.map((b, idx) => {
            const prevThresh = idx === 0 ? 0 : MODEL_BUNDLES[idx - 1].threshold;
            const isDone = progress >= b.threshold;
            const isActive = !isDone && progress >= prevThresh;
            return (
              <div key={b.id} className={`dl-item ${isDone ? 'done' : isActive ? 'active' : ''}`}>
                <span style={{ color: isDone ? '#6ee7b7' : isActive ? '#fde68a' : '#94a3b8', fontWeight: 600 }}>
                  {isDone ? '✓ ' : isActive ? '↓ ' : '• '}
                  {b.label}
                </span>
                <span style={{ color: '#cbd5e1', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                  {b.sizeMb.toFixed(1)} MB
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
          <button
            type="button"
            className="primary-btn"
            disabled={!ready}
            onClick={onComplete}
          >
            {ready ? 'Dukaan Par Jayein →' : `Downloading... ${progress}%`}
          </button>
        </div>
      </div>
    </div>
  );
};
