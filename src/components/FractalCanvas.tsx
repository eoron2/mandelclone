import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { FractalRenderer } from '../engine/FractalRenderer';
import type {
  ActiveGpuBackend,
  CameraState,
  FractalParams,
  GpuBackendPreference,
  RenderQualitySettings,
  RenderStats,
} from '../types/fractal';

export interface FractalCanvasHandle {
  captureSnapshot: (width: number, height: number) => Promise<Blob | null>;
}

interface FractalCanvasProps {
  params: FractalParams;
  camera: CameraState;
  quality: RenderQualitySettings;
  backendPreference: GpuBackendPreference;
  onCameraChange: (cam: CameraState) => void;
  onActiveBackendChange: (backend: ActiveGpuBackend) => void;
  onStatsUpdate: (stats: RenderStats) => void;
  onResetCamera: () => void;
}

export const FractalCanvas = forwardRef<FractalCanvasHandle, FractalCanvasProps>(
  function FractalCanvas(
    {
      params,
      camera,
      quality,
      backendPreference,
      onCameraChange,
      onActiveBackendChange,
      onStatsUpdate,
      onResetCamera,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<FractalRenderer | null>(null);

    const [contextError, setContextError] = useState<string | null>(null);
    const [canvasKey, setCanvasKey] = useState(0);

    // Live mutable refs for 60fps animation loop without re-creating RAF
    const paramsRef = useRef(params);
    const cameraRef = useRef(camera);
    const targetCameraRef = useRef(camera);
    const qualityRef = useRef(quality);
    const isInteractingRef = useRef(false);
    const interactTimeoutRef = useRef<number | null>(null);
    const timeRef = useRef(0);

    paramsRef.current = params;
    qualityRef.current = quality;

    // Sync external camera resets/presets smoothly
    useEffect(() => {
      cameraRef.current = camera;
      targetCameraRef.current = camera;
    }, [camera]);

    useImperativeHandle(ref, () => ({
      captureSnapshot: async (width: number, height: number) => {
        if (!rendererRef.current) return null;
        return rendererRef.current.capturePngBlob(
          width,
          height,
          timeRef.current,
          cameraRef.current,
          paramsRef.current
        );
      },
    }));

    const markInteracting = useCallback(() => {
      isInteractingRef.current = true;
      if (interactTimeoutRef.current !== null) {
        window.clearTimeout(interactTimeoutRef.current);
      }
      interactTimeoutRef.current = window.setTimeout(() => {
        isInteractingRef.current = false;
      }, 180);
    }, []);

    // Initialize WebGPU / WebGL2 renderer whenever backendPreference or canvasKey changes
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      let cancelled = false;
      setContextError(null);

      const renderer = new FractalRenderer(canvas);
      rendererRef.current = renderer;

      const handleWebGlLost = (e: Event) => {
        e.preventDefault();
        setContextError('חיבור המעבד הגרפי נקטע זמנית. משחזר הקשר...');
      };
      const handleWebGlRestored = () => {
        setContextError(null);
        setCanvasKey((k) => k + 1);
      };

      canvas.addEventListener('webglcontextlost', handleWebGlLost);
      canvas.addEventListener('webglcontextrestored', handleWebGlRestored);

      renderer
        .init(backendPreference, (reason) => {
          if (!cancelled) {
            setContextError(`שגיאת התקן גרפי: ${reason}`);
          }
        })
        .then((active) => {
          if (cancelled) {
            renderer.dispose();
            return;
          }
          onActiveBackendChange(active);
          if (active === 'none') {
            setContextError('הדפדפן אינו תומך ב-WebGPU או WebGL2 להרצת שיידרים תלת-ממדיים.');
          }
        });

      return () => {
        cancelled = true;
        canvas.removeEventListener('webglcontextlost', handleWebGlLost);
        canvas.removeEventListener('webglcontextrestored', handleWebGlRestored);
        renderer.dispose();
        rendererRef.current = null;
      };
    }, [backendPreference, canvasKey, onActiveBackendChange]);

    // Main render loop
    useEffect(() => {
      let rafId = 0;
      let lastFrame = performance.now();
      let fpsFrames = 0;
      let fpsTimer = lastFrame;
      let lastStatsSync = lastFrame;

      const renderLoop = (now: number) => {
        const dt = Math.min((now - lastFrame) / 1000, 0.1);
        lastFrame = now;

        const q = qualityRef.current;
        if (q.morphEnabled) {
          timeRef.current += dt * q.morphSpeed;
        }

        // Smooth camera damping + auto-orbit
        const tgt = targetCameraRef.current;
        if (q.autoOrbit && !isInteractingRef.current) {
          tgt.yaw += dt * 0.25 * q.autoOrbitSpeed;
        }

        const cur = cameraRef.current;
        const lerpFactor = 1 - Math.exp(-16 * dt);
        cur.yaw += (tgt.yaw - cur.yaw) * lerpFactor;
        cur.pitch += (tgt.pitch - cur.pitch) * lerpFactor;
        cur.distance += (tgt.distance - cur.distance) * lerpFactor;
        cur.fov += (tgt.fov - cur.fov) * lerpFactor;
        cur.target.x += (tgt.target.x - cur.target.x) * lerpFactor;
        cur.target.y += (tgt.target.y - cur.target.y) * lerpFactor;
        cur.target.z += (tgt.target.z - cur.target.z) * lerpFactor;

        // Animated morph parameters if enabled
        const baseParams = paramsRef.current;
        let effectiveParams = baseParams;
        if (q.morphEnabled) {
          const t = timeRef.current;
          effectiveParams = {
            ...baseParams,
            power:
              baseParams.fractalType === 'mandelbulb'
                ? baseParams.power + Math.sin(t * 0.7) * 0.65
                : baseParams.power,
            sliceOffset: baseParams.sliceOffset + Math.sin(t * 0.6) * 0.18,
            colorShift: (baseParams.colorShift + t * 0.04) % 1.0,
            juliaC: {
              x: baseParams.juliaC.x + Math.sin(t * 0.5) * 0.04,
              y: baseParams.juliaC.y + Math.cos(t * 0.45) * 0.04,
              z: baseParams.juliaC.z + Math.sin(t * 0.35) * 0.04,
            },
          };
        }

        const container = containerRef.current;
        const renderer = rendererRef.current;
        if (container && renderer && renderer.activeBackend !== 'none') {
          const rect = container.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          let activeScale = q.resolutionScale;
          if (q.adaptiveOnDrag && isInteractingRef.current && activeScale > 0.65) {
            activeScale = Math.max(0.55, activeScale * 0.65);
          }

          const renderW = Math.max(160, Math.floor(rect.width * dpr * activeScale));
          const renderH = Math.max(120, Math.floor(rect.height * dpr * activeScale));

          const t0 = performance.now();
          renderer.renderFrame(renderW, renderH, timeRef.current, cur, effectiveParams);
          const frameMs = performance.now() - t0;

          fpsFrames++;
          if (now - lastStatsSync >= 320) {
            const elapsed = (now - fpsTimer) / 1000;
            const fps = elapsed > 0 ? Math.round(fpsFrames / elapsed) : 60;
            onStatsUpdate({
              fps,
              frameTimeMs: Math.round(frameMs * 10) / 10,
              width: renderW,
              height: renderH,
              activeScale,
            });
            lastStatsSync = now;
            if (now - fpsTimer >= 1000) {
              fpsFrames = 0;
              fpsTimer = now;
            }
          }
        }

        rafId = requestAnimationFrame(renderLoop);
      };

      rafId = requestAnimationFrame(renderLoop);
      return () => cancelAnimationFrame(rafId);
    }, [onStatsUpdate]);

    // Mouse / Pointer Orbit, Pan & Pinch Zoom
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      let dragging = false;
      let dragMode: 'orbit' | 'pan' = 'orbit';
      let lastX = 0;
      let lastY = 0;
      const activePointers = new Map<number, { x: number; y: number }>();
      let lastPinchDist = 0;

      const onPointerDown = (e: PointerEvent) => {
        canvas.setPointerCapture(e.pointerId);
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 1) {
          dragging = true;
          dragMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
          lastX = e.clientX;
          lastY = e.clientY;
        } else if (activePointers.size === 2) {
          dragging = false;
          const pts = Array.from(activePointers.values());
          lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
        markInteracting();
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinchDist > 0) {
            const ratio = lastPinchDist / Math.max(dist, 1);
            const tgt = targetCameraRef.current;
            tgt.distance = Math.min(18, Math.max(0.25, tgt.distance * ratio));
            markInteracting();
          }
          lastPinchDist = dist;
          return;
        }

        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        const tgt = targetCameraRef.current;
        if (dragMode === 'orbit') {
          tgt.yaw -= dx * 0.0055;
          tgt.pitch = Math.max(
            -Math.PI * 0.48,
            Math.min(Math.PI * 0.48, tgt.pitch + dy * 0.0055)
          );
        } else {
          const panSpeed = tgt.distance * 0.0014;
          const cosY = Math.cos(tgt.yaw);
          const sinY = Math.sin(tgt.yaw);
          // Right vector in XZ plane
          tgt.target.x -= dx * cosY * panSpeed;
          tgt.target.z += dx * sinY * panSpeed;
          tgt.target.y += dy * panSpeed;
        }
        markInteracting();
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size < 2) {
          lastPinchDist = 0;
        }
        if (activePointers.size === 0) {
          dragging = false;
          onCameraChange({
            ...targetCameraRef.current,
            target: { ...targetCameraRef.current.target },
          });
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const tgt = targetCameraRef.current;
        const zoomFactor = Math.exp(e.deltaY * 0.0011);
        tgt.distance = Math.min(18, Math.max(0.2, tgt.distance * zoomFactor));
        markInteracting();
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('contextmenu', onContextMenu);

      return () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('contextmenu', onContextMenu);
      };
    }, [markInteracting, onCameraChange]);

    // Keyboard shortcuts (WASD orbit/zoom + R reset)
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        const tgt = targetCameraRef.current;
        const key = e.key.toLowerCase();
        if (key === 'r') {
          onResetCamera();
        } else if (key === 'a' || e.key === 'ArrowLeft') {
          tgt.yaw -= 0.08;
          markInteracting();
        } else if (key === 'd' || e.key === 'ArrowRight') {
          tgt.yaw += 0.08;
          markInteracting();
        } else if (key === 'w' || e.key === 'ArrowUp') {
          tgt.distance = Math.max(0.2, tgt.distance * 0.92);
          markInteracting();
        } else if (key === 's' || e.key === 'ArrowDown') {
          tgt.distance = Math.min(18, tgt.distance * 1.08);
          markInteracting();
        }
      };

      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [markInteracting, onResetCamera]);

    return (
      <div
        ref={containerRef}
        className="relative w-full h-full bg-zinc-950 select-none overflow-hidden"
      >
        <canvas
          key={`${backendPreference}-${canvasKey}`}
          ref={canvasRef}
          className="block w-full h-full cursor-grab active:cursor-grabbing touch-none"
        />

        {contextError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-zinc-950/90 backdrop-blur-md p-6">
            <div className="max-w-md text-center space-y-4 border border-white/10 bg-zinc-900/90 p-6 rounded-xl">
              <h2 className="text-lg font-semibold text-zinc-100">
                אתחול מנוע התלת-ממד נקטע
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">{contextError}</p>
              <button
                type="button"
                onClick={() => setCanvasKey((k) => k + 1)}
                className="px-4 py-2 text-sm font-medium bg-amber-500 text-zinc-950 rounded-lg hover:bg-amber-400 transition-colors"
              >
                נסה לאתחל מחדש
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
);
