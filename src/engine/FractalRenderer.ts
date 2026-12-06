import { COLOR_PALETTES, FRACTAL_TYPES } from '../data/presets';
import type {
  ActiveGpuBackend,
  CameraState,
  FractalParams,
  GpuBackendPreference,
  Vec3,
} from '../types/fractal';
import { FRACTAL_FRAGMENT_GLSL, FRACTAL_VERTEX_GLSL } from './shaders/fractalGlsl';
import { FRACTAL_WGSL } from './shaders/fractalWgsl';

// Lightweight WebGPU type declarations (avoids needing @types/webgpu)
interface GPUCanvasContextLike {
  configure: (config: {
    device: GPUDeviceLike;
    format: string;
    alphaMode?: 'opaque' | 'premultiplied';
  }) => void;
  getCurrentTexture: () => GPUTextureLike;
}

interface GPUTextureLike {
  createView: () => unknown;
  destroy?: () => void;
}

interface GPUBufferLike {
  mapAsync: (mode: number) => Promise<void>;
  getMappedRange: () => ArrayBuffer;
  unmap: () => void;
  destroy: () => void;
}

interface GPURenderPassEncoderLike {
  setPipeline: (pipeline: unknown) => void;
  setBindGroup: (index: number, bindGroup: unknown) => void;
  draw: (vertexCount: number) => void;
  end: () => void;
}

interface GPUCommandEncoderLike {
  beginRenderPass: (descriptor: unknown) => GPURenderPassEncoderLike;
  copyTextureToBuffer: (
    source: { texture: GPUTextureLike },
    destination: { buffer: GPUBufferLike; bytesPerRow: number },
    copySize: [number, number, number]
  ) => void;
  finish: () => unknown;
}

interface GPUDeviceLike {
  lost: Promise<{ reason?: string; message?: string }>;
  createShaderModule: (desc: { code: string }) => {
    getCompilationInfo?: () => Promise<{ messages: Array<{ type: string; message: string }> }>;
  };
  createBuffer: (desc: { size: number; usage: number }) => GPUBufferLike;
  createTexture: (desc: {
    size: [number, number, number];
    format: string;
    usage: number;
  }) => GPUTextureLike;
  createBindGroupLayout: (desc: unknown) => unknown;
  createPipelineLayout: (desc: unknown) => unknown;
  createRenderPipeline: (desc: unknown) => unknown;
  createBindGroup: (desc: unknown) => unknown;
  createCommandEncoder: () => GPUCommandEncoderLike;
  queue: {
    writeBuffer: (buffer: GPUBufferLike, offset: number, data: ArrayBufferView) => void;
    submit: (cmds: unknown[]) => void;
  };
  destroy?: () => void;
}

interface GPUAdapterLike {
  requestDevice: () => Promise<GPUDeviceLike>;
}

interface NavigatorGPU {
  gpu?: {
    requestAdapter: (opts?: { powerPreference?: 'high-performance' | 'low-power' }) => Promise<GPUAdapterLike | null>;
    getPreferredCanvasFormat: () => string;
  };
}

const GPU_BUFFER_USAGE_UNIFORM = 0x0040;
const GPU_BUFFER_USAGE_COPY_DST = 0x0008;
const GPU_BUFFER_USAGE_COPY_SRC = 0x0004;
const GPU_BUFFER_USAGE_MAP_READ = 0x0001;
const GPU_TEXTURE_USAGE_RENDER_ATTACHMENT = 0x0010;
const GPU_TEXTURE_USAGE_COPY_SRC = 0x0001;
const GPU_SHADER_STAGE_FRAGMENT = 0x0002;
const GPU_MAP_MODE_READ = 0x0001;

export function cameraPositionFromState(cam: CameraState): Vec3 {
  const cosPitch = Math.cos(cam.pitch);
  const sinPitch = Math.sin(cam.pitch);
  const sinYaw = Math.sin(cam.yaw);
  const cosYaw = Math.cos(cam.yaw);

  return {
    x: cam.target.x + cam.distance * cosPitch * sinYaw,
    y: cam.target.y + cam.distance * sinPitch,
    z: cam.target.z + cam.distance * cosPitch * cosYaw,
  };
}

export function packUniforms(
  width: number,
  height: number,
  time: number,
  camera: CameraState,
  params: FractalParams
): Float32Array {
  const buf = new Float32Array(60); // 15 * vec4
  const camPos = cameraPositionFromState(camera);
  const fIndex = Math.max(
    0,
    FRACTAL_TYPES.findIndex((f) => f.id === params.fractalType)
  );
  const palette =
    COLOR_PALETTES.find((p) => p.id === params.paletteId) ?? COLOR_PALETTES[0];

  // uData[0]: resolution.xy, time, fov
  buf[0] = width;
  buf[1] = height;
  buf[2] = time;
  buf[3] = camera.fov;

  // uData[1]: camPos.xyz, fractalType
  buf[4] = camPos.x;
  buf[5] = camPos.y;
  buf[6] = camPos.z;
  buf[7] = fIndex;

  // uData[2]: camTarget.xyz, power
  buf[8] = camera.target.x;
  buf[9] = camera.target.y;
  buf[10] = camera.target.z;
  buf[11] = params.power;

  // uData[3]: camUp.xyz, bailout
  buf[12] = 0;
  buf[13] = 1;
  buf[14] = 0;
  buf[15] = params.bailout;

  // uData[4]: iterations, maxSteps, detailFactor, sliceOffset
  buf[16] = params.iterations;
  buf[17] = params.maxSteps;
  buf[18] = params.detailFactor;
  buf[19] = params.sliceOffset;

  // uData[5]: juliaMode, juliaC.xyz
  buf[20] = params.juliaMode ? 1.0 : 0.0;
  buf[21] = params.juliaC.x;
  buf[22] = params.juliaC.y;
  buf[23] = params.juliaC.z;

  // uData[6]: foldScale, foldLimit, minRadius, colorShift
  buf[24] = params.foldScale;
  buf[25] = params.foldLimit;
  buf[26] = params.minRadius;
  buf[27] = params.colorShift;

  // uData[7]: palA.xyz, colorSat
  buf[28] = palette.a.x;
  buf[29] = palette.a.y;
  buf[30] = palette.a.z;
  buf[31] = params.colorSat;

  // uData[8]: palB.xyz, aoStrength
  buf[32] = palette.b.x;
  buf[33] = palette.b.y;
  buf[34] = palette.b.z;
  buf[35] = params.aoStrength;

  // uData[9]: palC.xyz, shadowSoftness
  buf[36] = palette.c.x;
  buf[37] = palette.c.y;
  buf[38] = palette.c.z;
  buf[39] = params.shadowSoftness;

  // uData[10]: palD.xyz, glowIntensity
  buf[40] = palette.d.x;
  buf[41] = palette.d.y;
  buf[42] = palette.d.z;
  buf[43] = params.glowIntensity;

  // uData[11]: lightAzimuth, lightElevation, lightIntensity, shadowEnabled
  buf[44] = params.lightAzimuth;
  buf[45] = params.lightElevation;
  buf[46] = params.lightIntensity;
  buf[47] = params.shadowEnabled ? 1.0 : 0.0;

  // uData[12]: roughness, metallic, specularStrength, bgDarkness
  buf[48] = params.roughness;
  buf[49] = params.metallic;
  buf[50] = params.specularStrength;
  buf[51] = params.bgDarkness;

  // uData[13]: bgColor.xyz, fogDensity
  buf[52] = palette.bg.x;
  buf[53] = palette.bg.y;
  buf[54] = palette.bg.z;
  buf[55] = params.fogDensity;

  // uData[14]: paletteMix, trapWeight, rimStrength, exposure
  buf[56] = params.paletteMix;
  buf[57] = params.trapWeight;
  buf[58] = params.rimStrength;
  buf[59] = params.exposure;

  return buf;
}

export class FractalRenderer {
  private canvas: HTMLCanvasElement;
  private backend: ActiveGpuBackend = 'none';
  private disposed = false;

  // WebGL2 state
  private gl: WebGL2RenderingContext | null = null;
  private glProgram: WebGLProgram | null = null;
  private glVao: WebGLVertexArrayObject | null = null;
  private glUniformLoc: WebGLUniformLocation | null = null;

  // WebGPU state
  private gpuDevice: GPUDeviceLike | null = null;
  private gpuContext: GPUCanvasContextLike | null = null;
  private gpuPipeline: unknown = null;
  private gpuUniformBuffer: GPUBufferLike | null = null;
  private gpuBindGroup: unknown = null;
  private gpuFormat = 'bgra8unorm';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  get activeBackend(): ActiveGpuBackend {
    return this.backend;
  }

  async init(
    preference: GpuBackendPreference,
    onContextLost?: (reason: string) => void
  ): Promise<ActiveGpuBackend> {
    if (preference === 'auto' || preference === 'webgpu') {
      const ok = await this.initWebGPU(onContextLost);
      if (ok) {
        this.backend = 'webgpu';
        return 'webgpu';
      }
      if (preference === 'webgpu') {
        // Fallback to WebGL2 if forced WebGPU fails
        const glOk = this.initWebGL2();
        this.backend = glOk ? 'webgl2' : 'none';
        return this.backend;
      }
    }

    const glOk = this.initWebGL2();
    this.backend = glOk ? 'webgl2' : 'none';
    return this.backend;
  }

  private async initWebGPU(
    onContextLost?: (reason: string) => void
  ): Promise<boolean> {
    const nav = navigator as NavigatorGPU;
    if (!nav.gpu) return false;

    try {
      const adapter = await nav.gpu.requestAdapter({
        powerPreference: 'high-performance',
      });
      if (!adapter) return false;

      const device = await adapter.requestDevice();
      if (this.disposed) {
        device.destroy?.();
        return false;
      }

      const context = this.canvas.getContext('webgpu') as unknown as GPUCanvasContextLike | null;
      if (!context) return false;

      const format = nav.gpu.getPreferredCanvasFormat();
      context.configure({
        device,
        format,
        alphaMode: 'opaque',
      });

      const shaderModule = device.createShaderModule({ code: FRACTAL_WGSL });
      if (typeof shaderModule.getCompilationInfo === 'function') {
        const info = await shaderModule.getCompilationInfo();
        const errors = info.messages.filter((m) => m.type === 'error');
        if (errors.length > 0) {
          console.error('WGSL compilation error:', errors);
          return false;
        }
      }

      const uniformBuffer = device.createBuffer({
        size: 15 * 16,
        usage: GPU_BUFFER_USAGE_UNIFORM | GPU_BUFFER_USAGE_COPY_DST,
      });

      const bindGroupLayout = device.createBindGroupLayout({
        entries: [
          {
            binding: 0,
            visibility: GPU_SHADER_STAGE_FRAGMENT,
            buffer: { type: 'uniform' },
          },
        ],
      });

      const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [bindGroupLayout],
      });

      const pipeline = device.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
          module: shaderModule,
          entryPoint: 'vs_main',
        },
        fragment: {
          module: shaderModule,
          entryPoint: 'fs_main',
          targets: [{ format }],
        },
        primitive: {
          topology: 'triangle-list',
        },
      });

      const bindGroup = device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          {
            binding: 0,
            resource: { buffer: uniformBuffer },
          },
        ],
      });

      device.lost.then((lostInfo) => {
        if (!this.disposed && onContextLost) {
          onContextLost(lostInfo.message || 'WebGPU device lost');
        }
      });

      this.gpuDevice = device;
      this.gpuContext = context;
      this.gpuFormat = format;
      this.gpuUniformBuffer = uniformBuffer;
      this.gpuPipeline = pipeline;
      this.gpuBindGroup = bindGroup;
      return true;
    } catch (err) {
      console.warn('WebGPU initialization failed, falling back to WebGL2:', err);
      return false;
    }
  }

  private initWebGL2(): boolean {
    const gl = this.canvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return false;

    const vs = this.compileGlShader(gl, gl.VERTEX_SHADER, FRACTAL_VERTEX_GLSL);
    const fs = this.compileGlShader(gl, gl.FRAGMENT_SHADER, FRACTAL_FRAGMENT_GLSL);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('WebGL2 link error:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return false;
    }

    const vao = gl.createVertexArray();
    const uniformLoc = gl.getUniformLocation(program, 'uData[0]');

    this.gl = gl;
    this.glProgram = program;
    this.glVao = vao;
    this.glUniformLoc = uniformLoc;
    return true;
  }

  private compileGlShader(
    gl: WebGL2RenderingContext,
    type: number,
    source: string
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('GLSL compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  renderFrame(
    width: number,
    height: number,
    time: number,
    camera: CameraState,
    params: FractalParams
  ): void {
    if (this.disposed || width <= 0 || height <= 0) return;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const uniformData = packUniforms(width, height, time, camera, params);

    if (
      this.backend === 'webgpu' &&
      this.gpuDevice &&
      this.gpuContext &&
      this.gpuPipeline &&
      this.gpuUniformBuffer &&
      this.gpuBindGroup
    ) {
      this.gpuDevice.queue.writeBuffer(this.gpuUniformBuffer, 0, uniformData);
      const textureView = this.gpuContext.getCurrentTexture().createView();
      const encoder = this.gpuDevice.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: textureView,
            clearValue: { r: 0.02, g: 0.02, b: 0.03, a: 1.0 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(this.gpuPipeline);
      pass.setBindGroup(0, this.gpuBindGroup);
      pass.draw(3);
      pass.end();
      this.gpuDevice.queue.submit([encoder.finish()]);
    } else if (this.backend === 'webgl2' && this.gl && this.glProgram) {
      const gl = this.gl;
      gl.viewport(0, 0, width, height);
      gl.useProgram(this.glProgram);
      if (this.glUniformLoc) {
        gl.uniform4fv(this.glUniformLoc, uniformData);
      }
      gl.bindVertexArray(this.glVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }
  }

  async capturePngBlob(
    targetWidth: number,
    targetHeight: number,
    time: number,
    camera: CameraState,
    params: FractalParams
  ): Promise<Blob | null> {
    if (this.disposed) return null;

    if (
      this.backend === 'webgpu' &&
      this.gpuDevice &&
      this.gpuPipeline &&
      this.gpuUniformBuffer &&
      this.gpuBindGroup
    ) {
      const device = this.gpuDevice;
      const bytesPerRow = Math.ceil((targetWidth * 4) / 256) * 256;
      const uniformData = packUniforms(targetWidth, targetHeight, time, camera, params);
      device.queue.writeBuffer(this.gpuUniformBuffer, 0, uniformData);

      const offscreenTex = device.createTexture({
        size: [targetWidth, targetHeight, 1],
        format: this.gpuFormat,
        usage: GPU_TEXTURE_USAGE_RENDER_ATTACHMENT | GPU_TEXTURE_USAGE_COPY_SRC,
      });

      const readBuffer = device.createBuffer({
        size: bytesPerRow * targetHeight,
        usage: GPU_BUFFER_USAGE_COPY_DST | GPU_BUFFER_USAGE_MAP_READ,
      });

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: offscreenTex.createView(),
            clearValue: { r: 0.02, g: 0.02, b: 0.03, a: 1.0 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(this.gpuPipeline);
      pass.setBindGroup(0, this.gpuBindGroup);
      pass.draw(3);
      pass.end();

      encoder.copyTextureToBuffer(
        { texture: offscreenTex },
        { buffer: readBuffer, bytesPerRow },
        [targetWidth, targetHeight, 1]
      );
      device.queue.submit([encoder.finish()]);

      await readBuffer.mapAsync(GPU_MAP_MODE_READ);
      const mapped = new Uint8Array(readBuffer.getMappedRange());
      const outCanvas = document.createElement('canvas');
      outCanvas.width = targetWidth;
      outCanvas.height = targetHeight;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) {
        readBuffer.unmap();
        readBuffer.destroy();
        offscreenTex.destroy?.();
        return null;
      }

      const imgData = ctx.createImageData(targetWidth, targetHeight);
      const isBgra = this.gpuFormat.startsWith('bgra');
      for (let y = 0; y < targetHeight; y++) {
        const srcRow = y * bytesPerRow;
        const dstRow = y * targetWidth * 4;
        for (let x = 0; x < targetWidth; x++) {
          const s = srcRow + x * 4;
          const d = dstRow + x * 4;
          if (isBgra) {
            imgData.data[d] = mapped[s + 2];
            imgData.data[d + 1] = mapped[s + 1];
            imgData.data[d + 2] = mapped[s];
            imgData.data[d + 3] = 255;
          } else {
            imgData.data[d] = mapped[s];
            imgData.data[d + 1] = mapped[s + 1];
            imgData.data[d + 2] = mapped[s + 2];
            imgData.data[d + 3] = 255;
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      readBuffer.unmap();
      readBuffer.destroy();
      offscreenTex.destroy?.();

      return await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((blob) => resolve(blob), 'image/png')
      );
    }

    // WebGL2 offscreen high-resolution export
    const offCanvas = document.createElement('canvas');
    offCanvas.width = targetWidth;
    offCanvas.height = targetHeight;
    const gl = offCanvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return null;

    const vs = this.compileGlShader(gl, gl.VERTEX_SHADER, FRACTAL_VERTEX_GLSL);
    const fs = this.compileGlShader(gl, gl.FRAGMENT_SHADER, FRACTAL_FRAGMENT_GLSL);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const vao = gl.createVertexArray();
    const loc = gl.getUniformLocation(prog, 'uData[0]');
    const uniformData = packUniforms(targetWidth, targetHeight, time, camera, params);

    gl.viewport(0, 0, targetWidth, targetHeight);
    gl.useProgram(prog);
    if (loc) gl.uniform4fv(loc, uniformData);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();

    const blob = await new Promise<Blob | null>((resolve) =>
      offCanvas.toBlob((b) => resolve(b), 'image/png')
    );

    gl.deleteVertexArray(vao);
    gl.deleteProgram(prog);
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();

    return blob;
  }

  dispose(): void {
    this.disposed = true;
    if (this.gl) {
      if (this.glVao) this.gl.deleteVertexArray(this.glVao);
      if (this.glProgram) this.gl.deleteProgram(this.glProgram);
      this.gl = null;
      this.glProgram = null;
      this.glVao = null;
    }
    if (this.gpuUniformBuffer) {
      this.gpuUniformBuffer.destroy();
      this.gpuUniformBuffer = null;
    }
    if (this.gpuDevice) {
      this.gpuDevice.destroy?.();
      this.gpuDevice = null;
    }
    this.gpuContext = null;
    this.gpuPipeline = null;
    this.gpuBindGroup = null;
  }
}
