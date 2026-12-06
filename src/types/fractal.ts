export type FractalTypeId =
  | 'mandelbulb'
  | 'mandelbox'
  | 'menger'
  | 'julia4d'
  | 'kleinian'
  | 'kaleidoscope';

export type GpuBackendPreference = 'auto' | 'webgpu' | 'webgl2';
export type ActiveGpuBackend = 'webgpu' | 'webgl2' | 'none';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CameraState {
  target: Vec3;
  yaw: number;    // radians
  pitch: number;  // radians
  distance: number;
  fov: number;    // degrees
}

export interface ColorPalette {
  id: string;
  name: string;
  a: Vec3;
  b: Vec3;
  c: Vec3;
  d: Vec3;
  bg: Vec3;
}

export interface FractalParams {
  fractalType: FractalTypeId;
  power: number;
  bailout: number;
  iterations: number;
  maxSteps: number;
  detailFactor: number;
  sliceOffset: number;

  // Julia & Folding parameters
  juliaMode: boolean;
  juliaC: Vec3;
  foldScale: number;
  foldLimit: number;
  minRadius: number;

  // Color & Surface Material
  paletteId: string;
  colorShift: number;
  colorSat: number;
  paletteMix: number;
  trapWeight: number;
  aoStrength: number;
  glowIntensity: number;
  roughness: number;
  metallic: number;
  specularStrength: number;

  // Lighting & Atmosphere
  lightAzimuth: number;
  lightElevation: number;
  lightIntensity: number;
  shadowEnabled: boolean;
  shadowSoftness: number;
  rimStrength: number;
  fogDensity: number;
  bgDarkness: number;
  exposure: number;
}

export interface RenderQualitySettings {
  resolutionScale: number; // 0.5, 0.75, 1.0, 1.25, 1.5
  adaptiveOnDrag: boolean;
  autoOrbit: boolean;
  autoOrbitSpeed: number;
  morphEnabled: boolean;
  morphSpeed: number;
}

export interface FractalPreset {
  id: string;
  name: string;
  subtitle: string;
  fractalType: FractalTypeId;
  params: Partial<FractalParams>;
  camera: CameraState;
}

export interface GpuHardwareInfo {
  webgpuSupported: boolean;
  webgl2Supported: boolean;
  isNvidia: boolean;
  vendor: string;
  renderer: string;
  architecture: string;
  device: string;
  powerPreference: 'high-performance' | 'default';
  maxTextureSize: number;
  activeBackend: ActiveGpuBackend;
  notes: string;
}

export interface RenderStats {
  fps: number;
  frameTimeMs: number;
  width: number;
  height: number;
  activeScale: number;
}
