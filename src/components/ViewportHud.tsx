import {
  Compass,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type {
  ActiveGpuBackend,
  GpuHardwareInfo,
  RenderStats,
} from '../types/fractal';

interface ViewportHudProps {
  stats: RenderStats;
  activeBackend: ActiveGpuBackend;
  gpuInfo: GpuHardwareInfo | null;
  autoOrbit: boolean;
  morphEnabled: boolean;
  uiHidden: boolean;
  onToggleAutoOrbit: () => void;
  onToggleMorph: () => void;
  onResetCamera: () => void;
  onToggleUiHidden: () => void;
}

export function ViewportHud({
  stats,
  activeBackend,
  gpuInfo,
  autoOrbit,
  morphEnabled,
  uiHidden,
  onToggleAutoOrbit,
  onToggleMorph,
  onResetCamera,
  onToggleUiHidden,
}: ViewportHudProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-2 px-4">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl bg-zinc-950/75 backdrop-blur-md border border-white/10 px-3 py-1.5 shadow-lg">
        {/* Quick Viewport Actions */}
        <button
          type="button"
          onClick={onToggleMorph}
          title="הפעל / השהה מורפינג"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            morphEnabled
              ? 'bg-amber-500/20 text-amber-300'
              : 'text-zinc-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          {morphEnabled ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          <span>מורפינג</span>
        </button>

        <button
          type="button"
          onClick={onToggleAutoOrbit}
          title="סיבוב מצלמה אוטומטי"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            autoOrbit
              ? 'bg-amber-500/20 text-amber-300'
              : 'text-zinc-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>סיבוב אוטומטי</span>
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          title="איפוס מצלמה (R)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 rounded-lg hover:bg-white/5 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>איפוס מבט</span>
        </button>

        <span className="hidden sm:inline-block h-4 w-px bg-white/10" aria-hidden="true" />

        {/* Unboxed Clean Telemetry Metadata */}
        <div
          className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 font-mono-num px-1.5"
          dir="ltr"
        >
          <span className="text-zinc-200 font-medium">{stats.fps} FPS</span>
          <span aria-hidden="true">·</span>
          <span>
            {stats.width}×{stats.height}
          </span>
          <span aria-hidden="true">·</span>
          <span className={gpuInfo?.isNvidia ? 'text-emerald-400' : 'text-zinc-300'}>
            {activeBackend === 'webgpu' ? 'WebGPU' : 'WebGL2'}
            {gpuInfo?.isNvidia ? ' (NVIDIA)' : ''}
          </span>
        </div>

        <span className="h-4 w-px bg-white/10" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleUiHidden}
          title={uiHidden ? 'הצג ממשק (H)' : 'הסתר ממשק לצפייה מלאה (H)'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 rounded-lg hover:bg-white/5 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {uiHidden ? (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span>הצג בקרה</span>
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>מסך נקי</span>
            </>
          )}
        </button>
      </div>

      {!uiHidden && (
        <div className="hidden md:flex items-center gap-2 text-[11px] text-zinc-400 bg-zinc-950/55 px-3 py-1 rounded-md backdrop-blur-sm">
          <span>גרירה שמאלית: סיבוב</span>
          <span aria-hidden="true">·</span>
          <span>Shift + גרירה / קליק ימני: הזזה</span>
          <span aria-hidden="true">·</span>
          <span>גלגלת: זום</span>
          <span aria-hidden="true">·</span>
          <span>R: איפוס</span>
        </div>
      )}
    </div>
  );
}
