import type { GpuHardwareInfo } from '../types/fractal';

interface WebGPUAdapterInfoLike {
  vendor?: string;
  architecture?: string;
  device?: string;
  description?: string;
}

interface WebGPUAdapterLike {
  info?: WebGPUAdapterInfoLike;
  requestAdapterInfo?: () => Promise<WebGPUAdapterInfoLike>;
  limits?: {
    maxTextureDimension2D?: number;
  };
}

interface NavigatorWithGPU {
  gpu?: {
    requestAdapter: (options?: {
      powerPreference?: 'high-performance' | 'low-power';
    }) => Promise<WebGPUAdapterLike | null>;
  };
}

function matchesNvidia(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('nvidia') ||
    lower.includes('geforce') ||
    lower.includes('rtx') ||
    lower.includes('gtx') ||
    lower.includes('quadro') ||
    lower.includes('tesla')
  );
}

export async function detectGpuHardware(): Promise<GpuHardwareInfo> {
  let webgpuSupported = false;
  let webgl2Supported = false;
  let vendor = 'לא זוהה';
  let renderer = 'מאפיין גרפי סטנדרטי';
  let architecture = '';
  let device = '';
  let maxTextureSize = 4096;
  let isNvidia = false;

  // 1. Probe WebGPU with high-performance preference (selects discrete NVIDIA GPU on hybrid systems)
  const nav = navigator as unknown as NavigatorWithGPU;
  if (typeof nav !== 'undefined' && nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter({
        powerPreference: 'high-performance',
      });
      if (adapter) {
        webgpuSupported = true;
        let info: WebGPUAdapterInfoLike | undefined = adapter.info;
        if (!info && typeof adapter.requestAdapterInfo === 'function') {
          try {
            info = await adapter.requestAdapterInfo();
          } catch {
            // Ignore if browser restricts adapter info
          }
        }
        if (info) {
          if (info.vendor) vendor = info.vendor;
          if (info.architecture) architecture = info.architecture;
          if (info.device) device = info.device;
          if (info.description) renderer = info.description;
          else if (info.device || info.vendor) {
            renderer = [info.vendor, info.architecture, info.device]
              .filter(Boolean)
              .join(' ');
          }
        }
        if (adapter.limits?.maxTextureDimension2D) {
          maxTextureSize = adapter.limits.maxTextureDimension2D;
        }
        if (matchesNvidia(`${vendor} ${renderer} ${architecture} ${device}`)) {
          isNvidia = true;
        }
      }
    } catch {
      webgpuSupported = false;
    }
  }

  // 2. Probe WebGL2 with high-performance preference (reveals exact UNMASKED_RENDERER_WEBGL including NVIDIA card name)
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: false,
    });
    if (gl) {
      webgl2Supported = true;
      const glMax = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      if (glMax && glMax > maxTextureSize) {
        maxTextureSize = glMax;
      }

      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugExt) {
        const unmaskedVendor = String(
          gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL) || ''
        );
        const unmaskedRenderer = String(
          gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || ''
        );

        if (unmaskedVendor && (vendor === 'לא זוהה' || matchesNvidia(unmaskedVendor))) {
          vendor = unmaskedVendor;
        }
        if (unmaskedRenderer && (renderer === 'מאפיין גרפי סטנדרטי' || matchesNvidia(unmaskedRenderer))) {
          renderer = unmaskedRenderer;
        }
        if (matchesNvidia(`${unmaskedVendor} ${unmaskedRenderer}`)) {
          isNvidia = true;
        }
      } else {
        const basicRenderer = String(gl.getParameter(gl.RENDERER) || '');
        if (basicRenderer && renderer === 'מאפיין גרפי סטנדרטי') {
          renderer = basicRenderer;
        }
        if (matchesNvidia(basicRenderer)) {
          isNvidia = true;
        }
      }

      // Release probing context cleanly
      const loseCtx = gl.getExtension('WEBGL_lose_context');
      if (loseCtx) loseCtx.loseContext();
    }
  } catch {
    webgl2Supported = false;
  }

  const activeBackend = webgpuSupported
    ? 'webgpu'
    : webgl2Supported
      ? 'webgl2'
      : 'none';

  let notes = '';
  if (isNvidia && webgpuSupported) {
    notes = 'כרטיס NVIDIA זוהה ופועל בהאצה ישירה דרך WebGPU (High-Performance).';
  } else if (isNvidia && webgl2Supported) {
    notes = 'כרטיס NVIDIA זוהה ופועל בהאצת חומרה מלאה דרך WebGL2 (High-Performance).';
  } else if (webgpuSupported) {
    notes = 'האצת WebGPU פעילה במצב High-Performance לבחירת מעבד גרפי ייעודי.';
  } else if (webgl2Supported) {
    notes = 'האצת WebGL2 פעילה במצב High-Performance על גבי המעבד הגרפי.';
  } else {
    notes = 'לא נמצאה תמיכה ב-WebGPU או WebGL2 בדפדפן זה.';
  }

  return {
    webgpuSupported,
    webgl2Supported,
    isNvidia,
    vendor,
    renderer,
    architecture,
    device,
    powerPreference: 'high-performance',
    maxTextureSize,
    activeBackend,
    notes,
  };
}
