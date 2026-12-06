import { useState } from 'react';
import {
  Camera,
  Cpu,
  Palette,
  RotateCcw,
  Sliders,
  Sun,
} from 'lucide-react';
import {
  COLOR_PALETTES,
  FRACTAL_PRESETS,
  FRACTAL_TYPES,
} from '../data/presets';
import type {
  ActiveGpuBackend,
  CameraState,
  FractalParams,
  FractalPreset,
  GpuBackendPreference,
  GpuHardwareInfo,
  RenderQualitySettings,
} from '../types/fractal';

type InspectorTab = 'formula' | 'material' | 'hardware';

interface ControlPanelProps {
  params: FractalParams;
  camera: CameraState;
  quality: RenderQualitySettings;
  activePresetId: string;
  gpuInfo: GpuHardwareInfo | null;
  activeBackend: ActiveGpuBackend;
  backendPreference: GpuBackendPreference;
  onParamsChange: (patch: Partial<FractalParams>) => void;
  onCameraChange: (cam: CameraState) => void;
  onQualityChange: (patch: Partial<RenderQualitySettings>) => void;
  onSelectPreset: (preset: FractalPreset) => void;
  onBackendPreferenceChange: (pref: GpuBackendPreference) => void;
  onResetDefaults: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  suffix?: string;
  onChange: (val: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  decimals = 2,
  suffix = '',
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-zinc-300 font-medium truncate">{label}</span>
        <span className="font-mono-num text-zinc-400 shrink-0" dir="ltr">
          {value.toFixed(decimals)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <div className="text-xs font-medium text-zinc-200">{label}</div>
        {description && (
          <div className="text-[11px] text-zinc-500 leading-snug mt-0.5">
            {description}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        dir="ltr"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-amber-500 ${
          checked ? 'bg-amber-500' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-zinc-950 transition-transform duration-150 ${
            checked ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function ControlPanel({
  params,
  camera,
  quality,
  activePresetId,
  gpuInfo,
  activeBackend,
  backendPreference,
  onParamsChange,
  onCameraChange,
  onQualityChange,
  onSelectPreset,
  onBackendPreferenceChange,
  onResetDefaults,
}: ControlPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('formula');

  const currentTypeMeta =
    FRACTAL_TYPES.find((f) => f.id === params.fractalType) ?? FRACTAL_TYPES[0];

  return (
    <aside className="flex flex-col h-full w-full bg-zinc-950/90 backdrop-blur-md border-s border-white/10 text-zinc-100">
      {/* Inspector Tab Bar */}
      <div className="p-3 border-b border-white/10 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-900/90 rounded-lg border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('formula')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'formula'
                ? 'bg-zinc-800 text-amber-400'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>נוסחה וצורה</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('material')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'material'
                ? 'bg-zinc-800 text-amber-400'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>חומר ותאורה</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hardware')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'hardware'
                ? 'bg-zinc-800 text-amber-400'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span>מצלמה ו-GPU</span>
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {activeTab === 'formula' && (
          <>
            {/* Curated Presets */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">
                  סצנות מוכנות (Presets)
                </h3>
                <button
                  type="button"
                  onClick={onResetDefaults}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>איפוס פרמטרים</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {FRACTAL_PRESETS.map((preset) => {
                  const selected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset)}
                      className={`text-right px-3 py-2 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-amber-500/12 border-amber-500/40 text-zinc-100'
                          : 'bg-zinc-900/50 border-white/5 text-zinc-300 hover:bg-zinc-900 hover:border-white/10'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">
                        {preset.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-white/8" />

            {/* Fractal Formula Selector */}
            <section className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-zinc-200">
                  אלגוריתם פרקטל
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {currentTypeMeta.formulaNote}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FRACTAL_TYPES.map((type) => {
                  const active = params.fractalType === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => onParamsChange({ fractalType: type.id })}
                      className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-center transition-colors whitespace-nowrap truncate ${
                        active
                          ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                          : 'bg-zinc-900/70 border-white/8 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {type.shortName}
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-white/8" />

            {/* Core Geometric Parameters */}
            <section className="space-y-3.5">
              <h3 className="text-xs font-semibold text-zinc-200">
                פרמטרים מתמטיים וגיאומטריה
              </h3>

              {params.fractalType === 'mandelbulb' && (
                <SliderRow
                  label="חזקה (Power)"
                  value={params.power}
                  min={2.0}
                  max={16.0}
                  step={0.05}
                  onChange={(v) => onParamsChange({ power: v })}
                />
              )}

              {(params.fractalType === 'mandelbox' ||
                params.fractalType === 'menger' ||
                params.fractalType === 'kleinian' ||
                params.fractalType === 'kaleidoscope') && (
                <SliderRow
                  label="קנה מידה / קיפול (Scale)"
                  value={params.foldScale}
                  min={params.fractalType === 'mandelbox' ? -3.0 : 1.1}
                  max={params.fractalType === 'mandelbox' ? 3.5 : 4.0}
                  step={0.02}
                  onChange={(v) => onParamsChange({ foldScale: v })}
                />
              )}

              {params.fractalType === 'mandelbox' && (
                <>
                  <SliderRow
                    label="גבול קיפול (Fold Limit)"
                    value={params.foldLimit}
                    min={0.4}
                    max={2.0}
                    step={0.02}
                    onChange={(v) => onParamsChange({ foldLimit: v })}
                  />
                  <SliderRow
                    label="רדיוס מינימלי (Min Radius)"
                    value={params.minRadius}
                    min={0.1}
                    max={1.2}
                    step={0.01}
                    onChange={(v) => onParamsChange({ minRadius: v })}
                  />
                </>
              )}

              {params.fractalType !== 'mandelbulb' &&
                params.fractalType !== 'mandelbox' && (
                  <SliderRow
                    label="היסט ממדי / פיתול (Slice / Twist)"
                    value={params.sliceOffset}
                    min={-1.2}
                    max={1.2}
                    step={0.01}
                    onChange={(v) => onParamsChange({ sliceOffset: v })}
                  />
                )}

              <SliderRow
                label="איטרציות פרקטל"
                value={params.iterations}
                min={3}
                max={24}
                step={1}
                decimals={0}
                onChange={(v) => onParamsChange({ iterations: v })}
              />
              <SliderRow
                label="צעדי Raymarching מרביים"
                value={params.maxSteps}
                min={60}
                max={240}
                step={5}
                decimals={0}
                onChange={(v) => onParamsChange({ maxSteps: v })}
              />
              <SliderRow
                label="חדות פרטים (Detail)"
                value={params.detailFactor}
                min={0.4}
                max={2.5}
                step={0.05}
                onChange={(v) => onParamsChange({ detailFactor: v })}
              />
            </section>

            {/* Julia Seed Section */}
            {(params.fractalType === 'mandelbulb' ||
              params.fractalType === 'julia4d') && (
              <>
                <hr className="border-white/8" />
                <section className="space-y-3">
                  {params.fractalType === 'mandelbulb' && (
                    <ToggleRow
                      label="מצב קבוצת ז׳וליה (Julia Mode)"
                      description="מפיק מבנים אורגניים מפוסלים סביב וקטור קבוע C"
                      checked={params.juliaMode}
                      onChange={(checked) => onParamsChange({ juliaMode: checked })}
                    />
                  )}
                  {(params.juliaMode || params.fractalType === 'julia4d') && (
                    <div className="space-y-3 pt-1">
                      <SliderRow
                        label="Julia C · X"
                        value={params.juliaC.x}
                        min={-1.2}
                        max={1.2}
                        step={0.01}
                        onChange={(x) =>
                          onParamsChange({ juliaC: { ...params.juliaC, x } })
                        }
                      />
                      <SliderRow
                        label="Julia C · Y"
                        value={params.juliaC.y}
                        min={-1.2}
                        max={1.2}
                        step={0.01}
                        onChange={(y) =>
                          onParamsChange({ juliaC: { ...params.juliaC, y } })
                        }
                      />
                      <SliderRow
                        label="Julia C · Z"
                        value={params.juliaC.z}
                        min={-1.2}
                        max={1.2}
                        step={0.01}
                        onChange={(z) =>
                          onParamsChange({ juliaC: { ...params.juliaC, z } })
                        }
                      />
                    </div>
                  )}
                </section>
              </>
            )}

            <hr className="border-white/8" />

            {/* Live Morphing */}
            <section className="space-y-3">
              <ToggleRow
                label="אנימציית מורפינג בזמן אמת"
                description="שינוי רציף של הפרקטל וגווני הצבע"
                checked={quality.morphEnabled}
                onChange={(checked) => onQualityChange({ morphEnabled: checked })}
              />
              {quality.morphEnabled && (
                <SliderRow
                  label="מהירות מורפינג"
                  value={quality.morphSpeed}
                  min={0.1}
                  max={2.5}
                  step={0.05}
                  suffix="x"
                  onChange={(v) => onQualityChange({ morphSpeed: v })}
                />
              )}
            </section>
          </>
        )}

        {activeTab === 'material' && (
          <>
            {/* Palette Selection */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">
                פלטת צבעים (Orbit Trap)
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {COLOR_PALETTES.map((pal) => {
                  const selected = params.paletteId === pal.id;
                  const c1 = `rgb(${Math.round((pal.a.x + pal.b.x) * 200)}, ${Math.round((pal.a.y + pal.b.y) * 200)}, ${Math.round((pal.a.z + pal.b.z) * 200)})`;
                  const c2 = `rgb(${Math.round(pal.a.x * 160)}, ${Math.round(pal.a.y * 160)}, ${Math.round(pal.a.z * 160)})`;
                  const c3 = `rgb(${Math.round(Math.abs(pal.a.x - pal.b.x) * 220)}, ${Math.round(Math.abs(pal.a.y - pal.b.y) * 220)}, ${Math.round(Math.abs(pal.a.z - pal.b.z) * 220)})`;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => onParamsChange({ paletteId: pal.id })}
                      className={`p-2 rounded-lg border text-right transition-colors ${
                        selected
                          ? 'bg-zinc-800 border-amber-500/60 text-zinc-100'
                          : 'bg-zinc-900/50 border-white/8 text-zinc-300 hover:bg-zinc-900'
                      }`}
                    >
                      <div
                        className="h-3 w-full rounded-sm mb-1.5"
                        style={{
                          background: `linear-gradient(90deg, ${c3}, ${c2}, ${c1})`,
                        }}
                      />
                      <div className="text-[11px] font-medium truncate">
                        {pal.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 pt-2">
                <SliderRow
                  label="הסטת פלטה (Color Shift)"
                  value={params.colorShift}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={(v) => onParamsChange({ colorShift: v })}
                />
                <SliderRow
                  label="רוויית צבע (Saturation)"
                  value={params.colorSat}
                  min={0}
                  max={1.8}
                  step={0.02}
                  onChange={(v) => onParamsChange({ colorSat: v })}
                />
                <SliderRow
                  label="איזון Orbit Trap מול עומק צעדים"
                  value={params.trapWeight}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => onParamsChange({ trapWeight: v })}
                />
              </div>
            </section>

            <hr className="border-white/8" />

            {/* Surface Material */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">
                חומר ופני שטח
              </h3>
              <SliderRow
                label="מתכתיות (Metallic)"
                value={params.metallic}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => onParamsChange({ metallic: v })}
              />
              <SliderRow
                label="חספוס (Roughness)"
                value={params.roughness}
                min={0.06}
                max={0.95}
                step={0.02}
                onChange={(v) => onParamsChange({ roughness: v })}
              />
              <SliderRow
                label="ברק והחזרת אור (Specular)"
                value={params.specularStrength}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onParamsChange({ specularStrength: v })}
              />
              <SliderRow
                label="הצללת שקעים (Ambient Occlusion)"
                value={params.aoStrength}
                min={0}
                max={1.4}
                step={0.02}
                onChange={(v) => onParamsChange({ aoStrength: v })}
              />
              <SliderRow
                label="זוהר פרקטלי (Glow)"
                value={params.glowIntensity}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => onParamsChange({ glowIntensity: v })}
              />
            </section>

            <hr className="border-white/8" />

            {/* Lighting & Shadows */}
            <section className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>תאורה, צללים ואווירה</span>
              </div>

              <ToggleRow
                label="צללים רכים (Raymarched Shadows)"
                checked={params.shadowEnabled}
                onChange={(checked) => onParamsChange({ shadowEnabled: checked })}
              />
              {params.shadowEnabled && (
                <SliderRow
                  label="רכות צל"
                  value={params.shadowSoftness}
                  min={2}
                  max={24}
                  step={0.5}
                  decimals={1}
                  onChange={(v) => onParamsChange({ shadowSoftness: v })}
                />
              )}

              <SliderRow
                label="זווית תאורה אופקית (Azimuth)"
                value={params.lightAzimuth}
                min={-3.14}
                max={3.14}
                step={0.04}
                onChange={(v) => onParamsChange({ lightAzimuth: v })}
              />
              <SliderRow
                label="גובה תאורה (Elevation)"
                value={params.lightElevation}
                min={-0.6}
                max={1.5}
                step={0.03}
                onChange={(v) => onParamsChange({ lightElevation: v })}
              />
              <SliderRow
                label="עוצמת תאורה ראשית"
                value={params.lightIntensity}
                min={0.3}
                max={2.5}
                step={0.05}
                onChange={(v) => onParamsChange({ lightIntensity: v })}
              />
              <SliderRow
                label="תאורת היקף (Rim Light)"
                value={params.rimStrength}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(v) => onParamsChange({ rimStrength: v })}
              />
              <SliderRow
                label="חשיפה (Exposure)"
                value={params.exposure}
                min={0.5}
                max={2.2}
                step={0.04}
                onChange={(v) => onParamsChange({ exposure: v })}
              />
              <SliderRow
                label="ערפל עומק (Fog)"
                value={params.fogDensity}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => onParamsChange({ fogDensity: v })}
              />
            </section>
          </>
        )}

        {activeTab === 'hardware' && (
          <>
            {/* Camera Settings */}
            <section className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>בקרת מצלמה</span>
              </div>

              <SliderRow
                label="שדה ראייה (FOV)"
                value={camera.fov}
                min={20}
                max={95}
                step={1}
                decimals={0}
                suffix="°"
                onChange={(fov) => onCameraChange({ ...camera, fov })}
              />
              <SliderRow
                label="מרחק ממרכז הסצנה"
                value={camera.distance}
                min={0.3}
                max={14}
                step={0.05}
                onChange={(distance) => onCameraChange({ ...camera, distance })}
              />

              <ToggleRow
                label="סיבוב אוטומטי של המצלמה"
                checked={quality.autoOrbit}
                onChange={(checked) => onQualityChange({ autoOrbit: checked })}
              />
              {quality.autoOrbit && (
                <SliderRow
                  label="מהירות סיבוב"
                  value={quality.autoOrbitSpeed}
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  suffix="x"
                  onChange={(v) => onQualityChange({ autoOrbitSpeed: v })}
                />
              )}
            </section>

            <hr className="border-white/8" />

            {/* Render Resolution & Performance */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">
                איכות רינדור וביצועים
              </h3>

              <div className="space-y-1.5">
                <div className="text-xs text-zinc-300 font-medium">
                  קנה מידה של רזולוציה
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[0.5, 0.75, 1.0, 1.25, 1.5].map((scale) => {
                    const active = Math.abs(quality.resolutionScale - scale) < 0.01;
                    return (
                      <button
                        key={scale}
                        type="button"
                        onClick={() => onQualityChange({ resolutionScale: scale })}
                        className={`py-1.5 text-[11px] font-mono-num rounded-md border transition-colors ${
                          active
                            ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                            : 'bg-zinc-900/70 border-white/8 text-zinc-300 hover:bg-zinc-800'
                        }`}
                        dir="ltr"
                      >
                        {scale}x
                      </button>
                    );
                  })}
                </div>
              </div>

              <ToggleRow
                label="התאמה דינמית בזמן גרירה"
                description="שומר על תנועה חלקה ב-60FPS בעת סיבוב ומחדד אוטומטית בעצירה"
                checked={quality.adaptiveOnDrag}
                onChange={(checked) => onQualityChange({ adaptiveOnDrag: checked })}
              />
            </section>

            <hr className="border-white/8" />

            {/* GPU Engine & NVIDIA Hardware Acceleration */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">
                מנוע עיבוד גרפי והאצת חומרה (GPU)
              </h3>

              <div className="space-y-1.5">
                <div className="text-xs text-zinc-300 font-medium">
                  בחירת Backend
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'auto', label: 'אוטומטי' },
                      { id: 'webgpu', label: 'WebGPU' },
                      { id: 'webgl2', label: 'WebGL2' },
                    ] as const
                  ).map((opt) => {
                    const active = backendPreference === opt.id;
                    const disabled =
                      (opt.id === 'webgpu' && gpuInfo && !gpuInfo.webgpuSupported) ||
                      (opt.id === 'webgl2' && gpuInfo && !gpuInfo.webgl2Supported);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(disabled)}
                        onClick={() => onBackendPreferenceChange(opt.id)}
                        className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                          disabled
                            ? 'bg-zinc-900/30 border-white/5 text-zinc-600 cursor-not-allowed'
                            : active
                              ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                              : 'bg-zinc-900/70 border-white/8 text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hardware Diagnostics Summary (Clean unboxed rows) */}
              {gpuInfo && (
                <div className="rounded-lg border border-white/10 bg-zinc-900/60 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">מנוע פעיל</span>
                    <span className="font-mono-num text-amber-400 font-medium" dir="ltr">
                      {activeBackend === 'webgpu'
                        ? 'WebGPU (High-Performance)'
                        : activeBackend === 'webgl2'
                          ? 'WebGL2 (High-Performance)'
                          : 'לא זמין'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">מעבד גרפי מזוהה</span>
                    <span
                      className={`font-mono-num text-left truncate max-w-[180px] ${
                        gpuInfo.isNvidia ? 'text-emerald-400 font-semibold' : 'text-zinc-200'
                      }`}
                      dir="ltr"
                      title={gpuInfo.renderer}
                    >
                      {gpuInfo.renderer}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">זיהוי NVIDIA</span>
                    <span
                      className={
                        gpuInfo.isNvidia ? 'text-emerald-400 font-medium' : 'text-zinc-400'
                      }
                    >
                      {gpuInfo.isNvidia ? 'פעיל — כרטיס NVIDIA בשימוש' : 'לא זוהה (משתמש ב-GPU הזמין)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">תמיכת ממשקים</span>
                    <span className="font-mono-num text-zinc-300" dir="ltr">
                      {gpuInfo.webgpuSupported ? 'WebGPU ✓' : 'WebGPU ✕'} ·{' '}
                      {gpuInfo.webgl2Supported ? 'WebGL2 ✓' : 'WebGL2 ✕'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 pt-1 border-t border-white/8 leading-relaxed">
                    {gpuInfo.notes}
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
