import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BillingModal } from './components/BillingModal';
import { DownloadScreen } from './components/DownloadScreen';
import { ErrorOverlay } from './components/ErrorOverlay';
import { GameHUD } from './components/GameHUD';
import { PortraitHint } from './components/PortraitHint';
import { SettingsModal } from './components/SettingsModal';
import { SmartphoneModal } from './components/SmartphoneModal';
import { TitleScreen } from './components/TitleScreen';
import { Windows11Modal } from './components/Windows11PC/Windows11Modal';
import { PurzaEngine } from './game/engine/PurzaEngine';
import {
  ASSET_PACK_KEY,
  createDefaultState,
  hasDownloadedAssetPack,
  loadNotesText,
} from './storage/persistence';
import type { GameSnapshot, W11AppId } from './types/game';
import type { PhoneAppId } from './components/SmartphoneModal';

const INITIAL_SNAPSHOT: GameSnapshot = {
  gameStarted: false,
  isFullscreen: false,
  isMuted: false,
  quality: 'medium',
  sensitivity: 1.0,
  fps: 0,
  phoneOpen: false,
  gameState: createDefaultState(),
  heldBox: null,
  interactLabel: null,
  marketingOrders: [],
  latestOrderNotification: null,
  truckCargoItems: [],
  wholesaleOrders: [],
  truckActive: false,
  truckPhase: 'idle',
  truckTelemetry: {
    active: false,
    phase: 'idle',
    x: 14.5,
    z: 30.5,
    yaw: 0,
    speedKmh: 0,
    progress: 0,
    routeIndex: 0,
    loadedBoxes: 0,
    deliveredStops: 0,
    totalStops: 4,
    destinationName: 'Purza Mart Loading Dock',
    etaSec: 0,
    waypoints: [],
    dropStops: [],
  },
  playerPose: {
    x: 0,
    z: 23,
    yaw: 0,
    floor: 'OUTSIDE',
  },
  pcCart: [],
  thumbnails: {},
  glbInfo: {},
  allCharSlots: [],
  billingSession: null,
  cctv: {
    selectedCam: -1,
    autoSweep: true,
    clockTag: 'DAY 1 09:00',
    panDeg: 0,
    zoomFov: 60,
    defaultFov: 60,
    customerCount: 0,
    zone: 'QUAD',
    camId: 'QUAD',
  },
  notes: loadNotesText(),
  tutorialStep: 0,
  tutorialDone: true,
};

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PurzaEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingGLBTargetRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [showDownload, setShowDownload] = useState(true);
  const [downloadFastMode, setDownloadFastMode] = useState(() => hasDownloadedAssetPack());

  const [pcOpen, setPcOpen] = useState(false);
  const [pcActiveTab, setPcActiveTab] = useState<W11AppId>('home');
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneInitialApp, setPhoneInitialApp] = useState<PhoneAppId | null>(null);
  const [phoneFocusedOrderId, setPhoneFocusedOrderId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [errorLogs, setErrorLogs] = useState<string[]>([]);

  const showToast = useCallback((msg: string, durationMs = 2600) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastVisible(false);
    }, durationMs);
  }, []);

  const appendError = useCallback((title: string, detail: string) => {
    const entry = `[${new Date().toLocaleTimeString()}] ${title}\n${detail || ''}`;
    setErrorLogs((prev) => [...prev, entry]);
  }, []);

  // Global error listeners
  useEffect(() => {
    const onErr = (e: ErrorEvent) => {
      const msg = `${e.message || 'Script Error'}${e.filename ? ` (${e.filename}:${e.lineno})` : ''}`;
      const stack = e.error?.stack ? `\n${e.error.stack}` : '';
      appendError('Runtime Error', msg + stack);
    };
    const onRej = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      const msg = r?.message ? String(r.message) : String(r);
      const stack = r?.stack ? `\n${r.stack}` : '';
      appendError('Unhandled Rejection', msg + stack);
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, [appendError]);

  // Mount Three.js PurzaEngine
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;

    const engine = new PurzaEngine(host, {
      onSnapshot: (snap) => setSnapshot(snap),
      onToast: showToast,
      onOpenPC: () => {
        setPhoneOpen(false);
        setPcOpen(true);
      },
      onTogglePhone: () => {
        setPhoneOpen((prev) => !prev);
      },
      onOpenBilling: () => {
        setPhoneOpen(false);
        setBillingOpen(true);
      },
      onCloseBilling: () => {
        setBillingOpen(false);
      },
      onError: appendError,
    });

    engineRef.current = engine;
    setSnapshot(engine.getSnapshot());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast, appendError]);

  // Sync modal flags to PurzaEngine so movement stops & 3D monitor/phone hand updates
  useEffect(() => {
    engineRef.current?.setModalFlags(
      pcOpen,
      pcOpen || settingsOpen || billingOpen || phoneOpen,
      phoneOpen
    );
  }, [pcOpen, settingsOpen, billingOpen, phoneOpen]);

  // Fullscreen logic
  const isNativeFs = () =>
    Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
    );

  const toggleFullscreen = useCallback(async () => {
    const el = document.documentElement;
    if (isNativeFs() || document.documentElement.classList.contains('immersive-fs')) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
      } catch {}
      el.classList.remove('immersive-fs');
      engineRef.current?.setFullscreenFlag(false);
      showToast('Fullscreen exit');
    } else {
      let ok = false;
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          ok = true;
        }
      } catch {}
      el.classList.add('immersive-fs');
      engineRef.current?.setFullscreenFlag(true);
      try {
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.(
          'landscape'
        );
      } catch {}
      showToast(ok ? 'Fullscreen ON' : 'Immersive Fullscreen ON');
    }
  }, [showToast]);

  useEffect(() => {
    const onFsChange = () => {
      if (!isNativeFs() && !document.documentElement.classList.contains('immersive-fs')) {
        engineRef.current?.setFullscreenFlag(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handlePickGLBFile = useCallback((modelId: string) => {
    pendingGLBTargetRef.current = modelId;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }, []);

  const handleFileSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = pendingGLBTargetRef.current;
    pendingGLBTargetRef.current = null;
    if (file && targetId) {
      engineRef.current?.importGLBFile(targetId, file);
    }
  }, []);

  const handleOpenOrderProfile = useCallback((orderId: string) => {
    setPcOpen(false);
    setSettingsOpen(false);
    setBillingOpen(false);
    setPhoneInitialApp('orders');
    setPhoneFocusedOrderId(orderId);
    setPhoneOpen(true);
  }, []);

  return (
    <>
      <div id="canvas-host" ref={canvasHostRef} />

      <div id="toast" className={toastVisible ? 'visible' : ''}>
        {toastMsg}
      </div>

      {showDownload && (
        <DownloadScreen
          fastMode={downloadFastMode}
          onComplete={() => setShowDownload(false)}
        />
      )}

      <TitleScreen
        visible={!showDownload && !snapshot.gameStarted}
        isFullscreen={snapshot.isFullscreen}
        onStart={() => engineRef.current?.startGame()}
        onToggleFullscreen={toggleFullscreen}
      />

      <GameHUD
        snapshot={snapshot}
        engine={engineRef.current}
        onOpenSettings={() => {
          setPhoneOpen(false);
          setSettingsOpen(true);
        }}
        onToggleFullscreen={toggleFullscreen}
        onTogglePhone={() => setPhoneOpen((p) => !p)}
        onOpenOrderProfile={handleOpenOrderProfile}
      />

      {phoneOpen && (
        <SmartphoneModal
          open={phoneOpen}
          snapshot={snapshot}
          engine={engineRef.current}
          initialApp={phoneInitialApp}
          initialOrderId={phoneFocusedOrderId}
          onConsumeInitialTarget={() => {
            setPhoneInitialApp(null);
            setPhoneFocusedOrderId(null);
          }}
          onClose={() => setPhoneOpen(false)}
        />
      )}

      {pcOpen && (
        <Windows11Modal
          open={pcOpen}
          activeTab={pcActiveTab}
          snapshot={snapshot}
          engine={engineRef.current}
          onSelectTab={(tab) => setPcActiveTab(tab)}
          onClose={() => setPcOpen(false)}
          onPickGLBFile={handlePickGLBFile}
        />
      )}

      {billingOpen && (
        <BillingModal
          open={billingOpen}
          session={snapshot.billingSession}
          engine={engineRef.current}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          open={settingsOpen}
          snapshot={snapshot}
          engine={engineRef.current}
          onClose={() => setSettingsOpen(false)}
          onOpenGLBStudio={() => {
            setSettingsOpen(false);
            setPcActiveTab('glb');
            setPcOpen(true);
          }}
          onReverifyAssets={() => {
            try {
              localStorage.removeItem(ASSET_PACK_KEY);
            } catch {}
            setSettingsOpen(false);
            setDownloadFastMode(false);
            setShowDownload(true);
          }}
        />
      )}

      <PortraitHint />

      <ErrorOverlay logs={errorLogs} onDismiss={() => setErrorLogs([])} />

      <input
        ref={fileInputRef}
        id="glb-file-input"
        type="file"
        accept=".glb,.gltf"
        style={{ display: 'none' }}
        onChange={handleFileSelected}
      />
    </>
  );
}

export default App;
