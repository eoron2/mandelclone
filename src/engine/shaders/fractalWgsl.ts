export const FRACTAL_WGSL = `
struct Uniforms {
  uData: array<vec4<f32>, 15>,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VertexOutput {
  @builtin(position) fragCoord: vec4<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOutput {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  var out: VertexOutput;
  out.fragCoord = vec4<f32>(positions[vid], 0.0, 1.0);
  return out;
}

struct DEHit {
  dist: f32,
  trap: f32,
  trapVec: vec3<f32>,
};

fn rotateXY(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

fn rotateXZ(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

fn deMandelbulb(pos: vec3<f32>, power: f32, bailout: f32, maxIter: i32, juliaMode: bool, juliaC: vec3<f32>) -> DEHit {
  var z = pos;
  let c = select(pos, juliaC, juliaMode);
  var dr: f32 = 1.0;
  var r: f32 = 0.0;
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);

  for (var i: i32 = 0; i < 32; i = i + 1) {
    if (i >= maxIter) { break; }
    r = length(z);
    if (r > bailout) { break; }

    minTrap = min(minTrap, r);
    trapVec = min(trapVec, abs(z));

    let safeR = max(r, 1e-6);
    var theta = acos(clamp(z.z / safeR, -1.0, 1.0));
    var phi = atan2(z.y, z.x);
    dr = pow(safeR, power - 1.0) * power * dr + 1.0;

    let zr = pow(safeR, power);
    theta = theta * power;
    phi = phi * power;

    z = zr * vec3<f32>(
      sin(theta) * cos(phi),
      sin(phi) * sin(theta),
      cos(theta)
    ) + c;
  }

  let finalR = max(length(z), 1e-6);
  let dist = 0.5 * log(finalR) * finalR / max(dr, 1e-6);
  return DEHit(dist, minTrap, trapVec);
}

fn deMandelbox(pos: vec3<f32>, scale: f32, foldLimit: f32, minRadius: f32, maxIter: i32) -> DEHit {
  var z = pos;
  var dr: f32 = 1.0;
  let fixedRadius2 = max(foldLimit * foldLimit, 0.01);
  let minRadius2 = max(minRadius * minRadius, 0.001);
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);

  var safeScale = scale;
  if (abs(scale) < 0.2) {
    safeScale = select(0.2, -0.2, scale < 0.0);
  }

  for (var i: i32 = 0; i < 32; i = i + 1) {
    if (i >= maxIter) { break; }

    z = clamp(z, vec3<f32>(-foldLimit), vec3<f32>(foldLimit)) * 2.0 - z;
    let r2 = dot(z, z);

    if (r2 < minRadius2) {
      let temp = fixedRadius2 / minRadius2;
      z = z * temp;
      dr = dr * temp;
    } else if (r2 < fixedRadius2) {
      let temp = fixedRadius2 / r2;
      z = z * temp;
      dr = dr * temp;
    }

    z = safeScale * z + pos;
    dr = dr * abs(safeScale) + 1.0;

    let r = length(z);
    minTrap = min(minTrap, r * 0.25);
    trapVec = min(trapVec, abs(z) * 0.35);
    if (r > 64.0) { break; }
  }

  let dist = length(z) / max(abs(dr), 1e-5);
  return DEHit(dist, minTrap, trapVec);
}

fn deMenger(pos: vec3<f32>, scale: f32, sliceOffset: f32, maxIter: i32) -> DEHit {
  var z = pos;
  let s = max(scale, 1.5);
  var d = max(max(abs(z.x), abs(z.y)), abs(z.z)) - 1.0;
  var p: f32 = 1.0;
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);

  for (var i: i32 = 0; i < 16; i = i + 1) {
    if (i >= maxIter) { break; }
    if (abs(sliceOffset) > 0.001) {
      z = rotateXY(z, sliceOffset * 0.35);
    }

    let zp = z * p;
    let a = (zp - 2.0 * floor(zp * 0.5)) - vec3<f32>(1.0);
    p = p * s;
    let r = abs(vec3<f32>(1.0) - s * abs(a));

    let da = max(r.x, r.y);
    let db = max(r.y, r.z);
    let dc = max(r.z, r.x);
    let c = (min(da, min(db, dc)) - 1.0) / p;

    if (c > d) {
      d = c;
    }
    minTrap = min(minTrap, length(a));
    trapVec = min(trapVec, abs(r) * 0.4);
  }

  return DEHit(d, minTrap, trapVec);
}

fn deJulia4D(pos: vec3<f32>, juliaC: vec3<f32>, sliceOffset: f32, bailout: f32, maxIter: i32) -> DEHit {
  var q = vec4<f32>(pos, sliceOffset);
  let c = vec4<f32>(juliaC, -0.18 + sliceOffset * 0.25);
  var dq: f32 = 1.0;
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);

  for (var i: i32 = 0; i < 32; i = i + 1) {
    if (i >= maxIter) { break; }
    let r = length(q);
    if (r > bailout) { break; }

    minTrap = min(minTrap, r);
    trapVec = min(trapVec, abs(q.xyz));

    dq = 2.0 * r * dq;
    q = vec4<f32>(
      q.x * q.x - dot(q.yzw, q.yzw),
      2.0 * q.x * q.yzw
    ) + c;
  }

  let r = max(length(q), 1e-6);
  let dist = 0.5 * r * log(r) / max(dq, 1e-6);
  return DEHit(dist, minTrap, trapVec);
}

fn deApollonian(pos: vec3<f32>, foldScale: f32, sliceOffset: f32, maxIter: i32) -> DEHit {
  var z = pos;
  var s: f32 = 1.0;
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);
  let kBase = clamp(foldScale, 0.85, 2.2);

  for (var i: i32 = 0; i < 16; i = i + 1) {
    if (i >= maxIter) { break; }
    z = vec3<f32>(-1.0) + 2.0 * fract(0.5 * z + vec3<f32>(0.5));
    let r2 = dot(z, z);
    let k = kBase / max(r2, 0.04);
    z = z * k;
    s = s * k;

    minTrap = min(minTrap, r2);
    trapVec = min(trapVec, abs(z) * 0.5);
  }

  let de = 0.25 * abs(z.y + sliceOffset * 0.2) / max(s, 1e-5);
  let bound = length(pos) - 1.48;
  return DEHit(max(de, bound), minTrap, trapVec);
}

fn deKaleidoscope(pos: vec3<f32>, foldScale: f32, sliceOffset: f32, maxIter: i32) -> DEHit {
  var z = pos;
  let s = max(foldScale, 1.3);
  var minTrap: f32 = 1e6;
  var trapVec = vec3<f32>(1e6);
  var scaleAcc: f32 = 1.0;

  for (var i: i32 = 0; i < 20; i = i + 1) {
    if (i >= maxIter) { break; }
    if (abs(sliceOffset) > 0.001) {
      z = rotateXZ(z, sliceOffset * 0.45);
    }

    if (z.x + z.y < 0.0) {
      let txy = -z.yx;
      z.x = txy.x;
      z.y = txy.y;
    }
    if (z.x + z.z < 0.0) {
      let txz = -z.zx;
      z.x = txz.x;
      z.z = txz.y;
    }
    if (z.y + z.z < 0.0) {
      let tyz = -z.zy;
      z.y = tyz.x;
      z.z = tyz.y;
    }

    z = z * s - vec3<f32>(s - 1.0);
    scaleAcc = scaleAcc * s;

    minTrap = min(minTrap, length(z) / scaleAcc);
    trapVec = min(trapVec, abs(z) / scaleAcc);
  }

  let dist = (length(z) - 1.2) / max(scaleAcc, 1e-5);
  return DEHit(dist, minTrap, trapVec);
}

fn mapScene(p: vec3<f32>) -> DEHit {
  let fType = i32(uniforms.uData[1].w + 0.5);
  let power = uniforms.uData[2].w;
  let bailout = uniforms.uData[3].w;
  let maxIter = i32(uniforms.uData[4].x + 0.5);
  let sliceOffset = uniforms.uData[4].w;
  let juliaMode = uniforms.uData[5].x > 0.5;
  let juliaC = uniforms.uData[5].yzw;
  let foldScale = uniforms.uData[6].x;
  let foldLimit = uniforms.uData[6].y;
  let minRadius = uniforms.uData[6].z;

  if (fType == 0) {
    return deMandelbulb(p, power, bailout, maxIter, juliaMode, juliaC);
  } else if (fType == 1) {
    return deMandelbox(p, foldScale, foldLimit, minRadius, maxIter);
  } else if (fType == 2) {
    return deMenger(p, foldScale, sliceOffset, maxIter);
  } else if (fType == 3) {
    return deJulia4D(p, juliaC, sliceOffset, bailout, maxIter);
  } else if (fType == 4) {
    return deApollonian(p, foldScale, sliceOffset, maxIter);
  } else {
    return deKaleidoscope(p, foldScale, sliceOffset, maxIter);
  }
}

fn calcNormal(p: vec3<f32>, eps: f32) -> vec3<f32> {
  let e = vec2<f32>(1.0, -1.0) * max(eps, 0.00005);
  return normalize(
    e.xyy * mapScene(p + e.xyy).dist +
    e.yyx * mapScene(p + e.yyx).dist +
    e.yxy * mapScene(p + e.yxy).dist +
    e.xxx * mapScene(p + e.xxx).dist
  );
}

fn calcAO(p: vec3<f32>, n: vec3<f32>, aoStrength: f32) -> f32 {
  var occ: f32 = 0.0;
  var sca: f32 = 1.0;
  for (var i: i32 = 0; i < 5; i = i + 1) {
    let h = 0.015 + 0.11 * f32(i) / 4.0;
    let d = mapScene(p + h * n).dist;
    occ = occ + (h - d) * sca;
    sca = sca * 0.72;
  }
  return clamp(1.0 - aoStrength * 2.2 * occ, 0.04, 1.0);
}

fn calcSoftShadow(ro: vec3<f32>, rd: vec3<f32>, mint: f32, maxt: f32, k: f32) -> f32 {
  var res: f32 = 1.0;
  var t = mint;
  for (var i: i32 = 0; i < 40; i = i + 1) {
    let h = mapScene(ro + rd * t).dist;
    if (h < 0.0003) { return 0.0; }
    res = min(res, k * h / max(t, 0.001));
    t = t + clamp(h, 0.004, 0.25);
    if (t > maxt) { break; }
  }
  return clamp(res, 0.0, 1.0);
}

fn cosinePalette(t: f32, a: vec3<f32>, b: vec3<f32>, c: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  return a + b * cos(6.2831853 * (c * t + d));
}

fn acesToneMap(x: vec3<f32>) -> vec3<f32> {
  let a: f32 = 2.51;
  let b: f32 = 0.03;
  let c: f32 = 2.43;
  let d: f32 = 0.59;
  let e: f32 = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(in: VertexOutput) -> @location(0) vec4<f32> {
  let res = uniforms.uData[0].xy;
  let fovDeg = uniforms.uData[0].w;
  let camPos = uniforms.uData[1].xyz;
  let camTarget = uniforms.uData[2].xyz;
  let camUp = uniforms.uData[3].xyz;

  let maxSteps = i32(uniforms.uData[4].y + 0.5);
  let detailFactor = max(uniforms.uData[4].z, 0.25);
  let colorShift = uniforms.uData[6].w;

  let palA = uniforms.uData[7].xyz;
  let colorSat = uniforms.uData[7].w;
  let palB = uniforms.uData[8].xyz;
  let aoStrength = uniforms.uData[8].w;
  let palC = uniforms.uData[9].xyz;
  let shadowSoftness = uniforms.uData[9].w;
  let palD = uniforms.uData[10].xyz;
  let glowIntensity = uniforms.uData[10].w;

  let lightAzimuth = uniforms.uData[11].x;
  let lightElevation = uniforms.uData[11].y;
  let lightIntensity = uniforms.uData[11].z;
  let shadowEnabled = uniforms.uData[11].w > 0.5;

  let roughness = clamp(uniforms.uData[12].x, 0.05, 1.0);
  let metallic = clamp(uniforms.uData[12].y, 0.0, 1.0);
  let specularStrength = uniforms.uData[12].z;
  let bgDarkness = uniforms.uData[12].w;

  let bgBase = uniforms.uData[13].xyz;
  let fogDensity = uniforms.uData[13].w;

  let paletteMix = uniforms.uData[14].x;
  let trapWeight = uniforms.uData[14].y;
  let rimStrength = uniforms.uData[14].z;
  let exposure = uniforms.uData[14].w;

  // WebGPU fragCoord.y is 0 at top -> flip Y to match right-handed Y-up camera
  let uv = vec2<f32>(
    in.fragCoord.x - 0.5 * res.x,
    0.5 * res.y - in.fragCoord.y
  ) / res.y;

  let ww = normalize(camTarget - camPos);
  let uu = normalize(cross(ww, camUp));
  let vv = cross(uu, ww);

  let fovScale = tan(radians(fovDeg) * 0.5);
  let rd = normalize(uv.x * fovScale * uu + uv.y * fovScale * vv + ww);

  let bgGrad = clamp(0.5 + 0.5 * rd.y, 0.0, 1.0);
  var skyCol = mix(
    bgBase * (1.2 - bgDarkness * 0.7),
    bgBase * (2.6 - bgDarkness * 1.4) + vec3<f32>(0.025, 0.03, 0.045),
    bgGrad
  );
  let centerGlow = exp(-2.2 * length(uv));
  skyCol = skyCol + bgBase * 0.45 * centerGlow;

  var t: f32 = 0.0;
  var minDist: f32 = 1e6;
  var hit = false;
  var finalHit = DEHit(100.0, 0.0, vec3<f32>(0.0));
  var stepsUsed: i32 = 0;
  let maxDist: f32 = 28.0;

  for (var i: i32 = 0; i < 256; i = i + 1) {
    if (i >= maxSteps) { break; }
    stepsUsed = i;
    let p = camPos + rd * t;
    let h = mapScene(p);
    minDist = min(minDist, h.dist);

    let eps = clamp(0.00045 * t / detailFactor, 0.00004, 0.0045);
    if (h.dist < eps) {
      hit = true;
      finalHit = h;
      break;
    }
    t = t + h.dist * 0.88;
    if (t > maxDist) { break; }
  }

  var col = skyCol;

  if (hit) {
    let p = camPos + rd * t;
    let eps = clamp(0.0006 * t / detailFactor, 0.00005, 0.005);
    let n = calcNormal(p, eps);

    let lightDir = normalize(vec3<f32>(
      cos(lightElevation) * sin(lightAzimuth),
      sin(lightElevation),
      cos(lightElevation) * cos(lightAzimuth)
    ));

    let stepRatio = f32(stepsUsed) / f32(max(maxSteps, 1));
    let trapScalar = mix(stepRatio, clamp(finalHit.trap * 1.35, 0.0, 1.0), trapWeight);
    let palColor = cosinePalette(trapScalar + colorShift, palA, palB, palC, palD);
    let trapAxisColor = cosinePalette(
      dot(finalHit.trapVec, vec3<f32>(0.45, 0.35, 0.2)) + colorShift + 0.25,
      palA, palB, palC, palD
    );
    var baseAlbedo = mix(vec3<f32>(0.75), mix(palColor, trapAxisColor, 0.42), paletteMix);

    let luma = dot(baseAlbedo, vec3<f32>(0.2126, 0.7152, 0.0722));
    baseAlbedo = clamp(mix(vec3<f32>(luma), baseAlbedo, colorSat), vec3<f32>(0.0), vec3<f32>(1.2));

    let ao = calcAO(p, n, aoStrength);
    let diff = max(dot(n, lightDir), 0.0);

    var shadow: f32 = 1.0;
    if (shadowEnabled && diff > 0.001) {
      shadow = calcSoftShadow(p + n * eps * 2.5, lightDir, 0.01, 5.5, shadowSoftness);
    }

    let halfVec = normalize(lightDir - rd);
    let shininess = mix(140.0, 6.0, roughness * roughness);
    let specNorm = (shininess + 8.0) / 25.1327;
    let spec = pow(max(dot(n, halfVec), 0.0), shininess) * specNorm * 0.22;

    let specTint = mix(vec3<f32>(1.0), baseAlbedo, metallic);
    let diffuseAlbedo = baseAlbedo * (1.0 - metallic * 0.65);

    let keyCol = vec3<f32>(1.0, 0.96, 0.90) * lightIntensity;
    let direct = (diffuseAlbedo * diff + specTint * spec * specularStrength) * keyCol * shadow;

    let skyFill = 0.5 + 0.5 * n.y;
    let fillCol = mix(vec3<f32>(0.14, 0.12, 0.10), vec3<f32>(0.24, 0.30, 0.42), skyFill);
    let ambient = diffuseAlbedo * fillCol * ao * 0.65;

    let fresnel = pow(clamp(1.0 - max(dot(n, -rd), 0.0), 0.0, 1.0), 3.2);
    let rimCol = mix(vec3<f32>(0.85, 0.9, 1.0), palColor, 0.45);
    let rim = rimCol * fresnel * rimStrength * (0.3 + 0.7 * ao);

    let glow = palColor * pow(stepRatio, 1.6) * glowIntensity * 1.4;

    col = direct + ambient + rim + glow;

    let fogAmount = 1.0 - exp(-t * t * fogDensity * 0.015);
    col = mix(col, skyCol, clamp(fogAmount, 0.0, 1.0));
  } else {
    let halo = exp(-minDist * 18.0) * glowIntensity * 0.65;
    let haloColor = cosinePalette(colorShift + 0.35, palA, palB, palC, palD);
    col = col + haloColor * halo;
  }

  col = col * exposure;
  col = acesToneMap(col);
  col = pow(col, vec3<f32>(1.0 / 2.2));

  return vec4<f32>(col, 1.0);
}
`;
