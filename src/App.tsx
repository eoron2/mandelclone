import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, PanelRightClose, PanelRightOpen } from 'lucide-react';
import {
  FractalCanvas,
  type FractalCanvasHandle,
} from './components/FractalCanvas';
import { ControlPanel } from './components/ControlPanel';
import { ViewportHud } from './components/ViewportHud';
import { DEFAULT_PARAMS, FRACTAL_PRESETS } from './data/presets';
import { detectGpuHardware } from './engine/gpuDetector';
import type {
  ActiveGpuBackend,
  CameraState,
  FractalParams,
  FractalPreset,
  FractalTypeId,
  GpuBackendPreference,
  GpuHardwareInfo,
  RenderQualitySettings,
  RenderStats,
} from './types/fractal';

const INITIAL_PRESET = FRACTAL_PRESETS[0];

export default function App() {
  const canvasHandleRef = useRef<FractalCanvasHandle | null>(null);

  const [params, setParams] = useState<FractalParams>({
    ...DEFAULT_PARAMS,
    ...INITIAL_PRESET.params,
  });
  const [camera, setCamera] = useState<CameraState>({
    ...INITIAL_PRESET.camera,
    target: { ...INITIAL_PRESET.camera.target },
  });
  const [activePresetId, setActivePresetId] = useState<string>(
    INITIAL_PRESET.id
  );
  const [quality, setQuality] = useState<RenderQualitySettings>({
    resolutionScale: 1.0,
    adaptiveOnDrag: true,
    autoOrbit: false,
    autoOrbitSpeed: 0.7,
    morphEnabled: false,
    morphSpeed: 0.8,
  });

  const [gpuInfo, setGpuInfo] = useState<GpuHardwareInfo | null>(null);
  const [backendPreference, setBackendPreference] =
    useState<GpuBackendPreference>('auto');
  const [activeBackend, setActiveBackend] =
    useState<ActiveGpuBackend>('webgpu');
  const [stats, setStats] = useState<RenderStats>({
    fps: 60,
    frameTimeMs: 0,
    width: 1280,
    height: 720,
    activeScale: 1,
  });

  const [panelOpen, setPanelOpen] = useState(true);
  const [uiHidden, setUiHidden] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Detect NVIDIA / WebGPU / WebGL2 hardware on mount
  useEffect(() => {
    let mounted = true;
    detectGpuHardware().then((info) => {
      if (mounted) setGpuInfo(info);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Keyboard shortcut 'H' to toggle clean fullscreen mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'h') {
        setUiHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleParamsChange = useCallback((patch: Partial<FractalParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleQualityChange = useCallback(
    (patch: Partial<RenderQualitySettings>) => {
      setQuality((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleSelectPreset = useCallback((preset: FractalPreset) => {
    setActivePresetId(preset.id);
    setParams({
      ...DEFAULT_PARAMS,
      ...preset.params,
    });
    setCamera({
      ...preset.camera,
      target: { ...preset.camera.target },
    });
  }, []);

  const handleQuickFamily = useCallback((typeId: FractalTypeId) => {
    const matchingPreset = FRACTAL_PRESETS.find((p) => p.fractalType === typeId);
    if (matchingPreset) {
      handleSelectPreset(matchingPreset);
    } else {
      setParams((prev) => ({ ...prev, fractalType: typeId }));
    }
  }, [handleSelectPreset]);

  const handleResetCamera = useCallback(() => {
    const preset =
      FRACTAL_PRESETS.find((p) => p.id === activePresetId) ?? INITIAL_PRESET;
    setCamera({
      ...preset.camera,
      target: { ...preset.camera.target },
    });
  }, [activePresetId]);

  const handleResetDefaults = useCallback(() => {
    handleSelectPreset(INITIAL_PRESET);
  }, [handleSelectPreset]);

  const handleExportPng = useCallback(
    async (width: number, height: number) => {
      if (!canvasHandleRef.current || isExporting) return;
      setIsExporting(true);
      setExportMenuOpen(false);
      try {
        const blob = await canvasHandleRef.current.captureSnapshot(width, height);
        if (blob) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `mandelbulb-${params.fractalType}-${width}x${height}.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }
      } finally {
        setIsExporting(false);
      }
    },
    [isExporting, params.fractalType]
  );

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Top Bar: Strict 3-Zone Contract */}
      {!uiHidden && (
        <header className="relative z-30 flex items-center justify-between gap-8 px-5 py-3 bg-zinc-950/95 border-b border-white/10 shrink-0">
          {/* Zone 1: Single-line Brand Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleResetDefaults();
            }}
            className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            Mandelbulb 3D Studio
          </a>

          {/* Zone 2: 4 Single-line Fractal Family Quick Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            {(
              [
                { id: 'mandelbulb', label: 'Mandelbulb' },
                { id: 'mandelbox', label: 'Mandelbox' },
                { id: 'menger', label: 'Menger' },
                { id: 'julia4d', label: 'Julia 4D' },
              ] as const
            ).map((item) => {
              const active = params.fractalType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleQuickFamily(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-amber-400 border-amber-400'
                      : 'border-transparent hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action CTA */}
          <div className="relative shrink-0">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-zinc-950 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'מייצא תמונה...' : 'ייצוא PNG'}</span>
            </button>

            {exportMenuOpen && (
              <div className="absolute left-0 mt-2 w-52 rounded-xl bg-zinc-900 border border-white/10 shadow-2xl p-1.5 z-50">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 border-b border-white/8 mb-1">
                  בחר רזולוציית רינדור לייצוא
                </div>
                {[
                  { label: 'Full HD (1920×1080)', w: 1920, h: 1080 },
                  { label: '2K QHD (2560×1440)', w: 2560, h: 1440 },
                  { label: '4K UHD (3840×2160)', w: 3840, h: 2160 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleExportPng(opt.w, opt.h)}
                    className="w-full text-right px-2.5 py-2 text-xs text-zinc-200 rounded-lg hover:bg-white/10 transition-colors font-mono-num"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>
      )}

      {/* Workspace Area: Full Viewport 3D Canvas + Collapsible Inspector */}
      <main className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* 3D Viewport */}
        <div className="relative flex-1 min-w-0 h-full">
          <FractalCanvas
            ref={canvasHandleRef}
            params={params}
            camera={camera}
            quality={quality}
            backendPreference={backendPreference}
            onCameraChange={setCamera}
            onActiveBackendChange={setActiveBackend}
            onStatsUpdate={setStats}
            onResetCamera={handleResetCamera}
          />

          {/* Inspector Drawer Toggle Button (Floating on edge of viewport) */}
          {!uiHidden && (
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              aria-label={panelOpen ? 'סגור פאנל בקרה' : 'פתח פאנל בקרה'}
              className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-zinc-950/80 backdrop-blur-md border border-white/10 text-zinc-200 rounded-lg hover:bg-zinc-900 transition-colors whitespace-nowrap"
            >
              {panelOpen ? (
                <>
                  <PanelRightClose className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline">הסתר סרגל</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="w-4 h-4 text-amber-400" />
                  <span>בקרת פרקטל</span>
                </>
              )}
            </button>
          )}

          {/* Bottom Floating Camera & Telemetry HUD */}
          <ViewportHud
            stats={stats}
            activeBackend={activeBackend}
            gpuInfo={gpuInfo}
            autoOrbit={quality.autoOrbit}
            morphEnabled={quality.morphEnabled}
            uiHidden={uiHidden}
            onToggleAutoOrbit={() =>
              handleQualityChange({ autoOrbit: !quality.autoOrbit })
            }
            onToggleMorph={() =>
              handleQualityChange({ morphEnabled: !quality.morphEnabled })
            }
            onResetCamera={handleResetCamera}
            onToggleUiHidden={() => setUiHidden((u) => !u)}
          />
        </div>

        {/* Collapsible Inspector Sidebar (Desktop: side panel, Mobile: slide-over drawer) */}
        {!uiHidden && panelOpen && (
          <div className="absolute inset-y-0 right-0 z-20 w-80 sm:w-[340px] md:static md:w-[350px] shrink-0 h-full shadow-2xl md:shadow-none">
            <ControlPanel
              params={params}
              camera={camera}
              quality={quality}
              activePresetId={activePresetId}
              gpuInfo={gpuInfo}
              activeBackend={activeBackend}
              backendPreference={backendPreference}
              onParamsChange={handleParamsChange}
              onCameraChange={setCamera}
              onQualityChange={handleQualityChange}
              onSelectPreset={handleSelectPreset}
              onBackendPreferenceChange={setBackendPreference}
              onResetDefaults={handleResetDefaults}
            />
          </div>
        )}
      </main>
    </div>
  );
}
