export const FRACTAL_VERTEX_GLSL = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  vec2 positions[3] = vec2[3](
    vec2(-1.0, -1.0),
    vec2( 3.0, -1.0),
    vec2(-1.0,  3.0)
  );
  vec2 p = positions[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const FRACTAL_FRAGMENT_GLSL = `#version 300 es
precision highp float;

uniform vec4 uData[15];
out vec4 fragColor;

struct DEHit {
  float dist;
  float trap;
  vec3 trapVec;
};

vec3 rotateXY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

vec3 rotateXZ(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

DEHit deMandelbulb(vec3 pos, float power, float bailout, int maxIter, bool juliaMode, vec3 juliaC) {
  vec3 z = pos;
  vec3 c = juliaMode ? juliaC : pos;
  float dr = 1.0;
  float r = 0.0;
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);

  for (int i = 0; i < 32; i++) {
    if (i >= maxIter) break;
    r = length(z);
    if (r > bailout) break;

    minTrap = min(minTrap, r);
    trapVec = min(trapVec, abs(z));

    float safeR = max(r, 1e-6);
    float theta = acos(clamp(z.z / safeR, -1.0, 1.0));
    float phi = atan(z.y, z.x);
    dr = pow(safeR, power - 1.0) * power * dr + 1.0;

    float zr = pow(safeR, power);
    theta *= power;
    phi *= power;

    z = zr * vec3(
      sin(theta) * cos(phi),
      sin(phi) * sin(theta),
      cos(theta)
    ) + c;
  }

  float finalR = max(length(z), 1e-6);
  float dist = 0.5 * log(finalR) * finalR / max(dr, 1e-6);
  return DEHit(dist, minTrap, trapVec);
}

DEHit deMandelbox(vec3 pos, float scale, float foldLimit, float minRadius, int maxIter) {
  vec3 z = pos;
  float dr = 1.0;
  float fixedRadius2 = max(foldLimit * foldLimit, 0.01);
  float minRadius2 = max(minRadius * minRadius, 0.001);
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);

  float safeScale = abs(scale) < 0.2 ? (scale < 0.0 ? -0.2 : 0.2) : scale;

  for (int i = 0; i < 32; i++) {
    if (i >= maxIter) break;

    z = clamp(z, -foldLimit, foldLimit) * 2.0 - z;
    float r2 = dot(z, z);

    if (r2 < minRadius2) {
      float temp = fixedRadius2 / minRadius2;
      z *= temp;
      dr *= temp;
    } else if (r2 < fixedRadius2) {
      float temp = fixedRadius2 / r2;
      z *= temp;
      dr *= temp;
    }

    z = safeScale * z + pos;
    dr = dr * abs(safeScale) + 1.0;

    float r = length(z);
    minTrap = min(minTrap, r * 0.25);
    trapVec = min(trapVec, abs(z) * 0.35);
    if (r > 64.0) break;
  }

  float dist = length(z) / max(abs(dr), 1e-5);
  return DEHit(dist, minTrap, trapVec);
}

DEHit deMenger(vec3 pos, float scale, float sliceOffset, int maxIter) {
  vec3 z = pos;
  float s = max(scale, 1.5);
  float d = max(max(abs(z.x), abs(z.y)), abs(z.z)) - 1.0;
  float p = 1.0;
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);

  for (int i = 0; i < 16; i++) {
    if (i >= maxIter) break;
    if (abs(sliceOffset) > 0.001) {
      z = rotateXY(z, sliceOffset * 0.35);
    }

    vec3 a = mod(z * p, 2.0) - 1.0;
    p *= s;
    vec3 r = abs(1.0 - s * abs(a));

    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / p;

    if (c > d) {
      d = c;
    }
    minTrap = min(minTrap, length(a));
    trapVec = min(trapVec, abs(r) * 0.4);
  }

  return DEHit(d, minTrap, trapVec);
}

DEHit deJulia4D(vec3 pos, vec3 juliaC, float sliceOffset, float bailout, int maxIter) {
  vec4 q = vec4(pos, sliceOffset);
  vec4 c = vec4(juliaC, -0.18 + sliceOffset * 0.25);
  float dq = 1.0;
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);

  for (int i = 0; i < 32; i++) {
    if (i >= maxIter) break;
    float r = length(q);
    if (r > bailout) break;

    minTrap = min(minTrap, r);
    trapVec = min(trapVec, abs(q.xyz));

    dq = 2.0 * r * dq;
    q = vec4(
      q.x * q.x - dot(q.yzw, q.yzw),
      2.0 * q.x * q.yzw
    ) + c;
  }

  float r = max(length(q), 1e-6);
  float dist = 0.5 * r * log(r) / max(dq, 1e-6);
  return DEHit(dist, minTrap, trapVec);
}

DEHit deApollonian(vec3 pos, float foldScale, float sliceOffset, int maxIter) {
  vec3 z = pos;
  float s = 1.0;
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);
  float kBase = clamp(foldScale, 0.85, 2.2);

  for (int i = 0; i < 16; i++) {
    if (i >= maxIter) break;
    z = -1.0 + 2.0 * fract(0.5 * z + 0.5);
    float r2 = dot(z, z);
    float k = kBase / max(r2, 0.04);
    z *= k;
    s *= k;

    minTrap = min(minTrap, r2);
    trapVec = min(trapVec, abs(z) * 0.5);
  }

  float de = 0.25 * abs(z.y + sliceOffset * 0.2) / max(s, 1e-5);
  float bound = length(pos) - 1.48;
  return DEHit(max(de, bound), minTrap, trapVec);
}

DEHit deKaleidoscope(vec3 pos, float foldScale, float sliceOffset, int maxIter) {
  vec3 z = pos;
  float s = max(foldScale, 1.3);
  float minTrap = 1e6;
  vec3 trapVec = vec3(1e6);
  float scaleAcc = 1.0;

  for (int i = 0; i < 20; i++) {
    if (i >= maxIter) break;
    if (abs(sliceOffset) > 0.001) {
      z = rotateXZ(z, sliceOffset * 0.45);
    }

    if (z.x + z.y < 0.0) z.xy = -z.yx;
    if (z.x + z.z < 0.0) z.xz = -z.zx;
    if (z.y + z.z < 0.0) z.yz = -z.zy;

    z = z * s - vec3(s - 1.0);
    scaleAcc *= s;

    minTrap = min(minTrap, length(z) / scaleAcc);
    trapVec = min(trapVec, abs(z) / scaleAcc);
  }

  float dist = (length(z) - 1.2) / max(scaleAcc, 1e-5);
  return DEHit(dist, minTrap, trapVec);
}

DEHit mapScene(vec3 p) {
  int fType = int(uData[1].w + 0.5);
  float power = uData[2].w;
  float bailout = uData[3].w;
  int maxIter = int(uData[4].x + 0.5);
  float sliceOffset = uData[4].w;
  bool juliaMode = uData[5].x > 0.5;
  vec3 juliaC = uData[5].yzw;
  float foldScale = uData[6].x;
  float foldLimit = uData[6].y;
  float minRadius = uData[6].z;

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

vec3 calcNormal(vec3 p, float eps) {
  vec2 e = vec2(1.0, -1.0) * max(eps, 0.00005);
  return normalize(
    e.xyy * mapScene(p + e.xyy).dist +
    e.yyx * mapScene(p + e.yyx).dist +
    e.yxy * mapScene(p + e.yxy).dist +
    e.xxx * mapScene(p + e.xxx).dist
  );
}

float calcAO(vec3 p, vec3 n, float aoStrength) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.015 + 0.11 * float(i) / 4.0;
    float d = mapScene(p + h * n).dist;
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - aoStrength * 2.2 * occ, 0.04, 1.0);
}

float calcSoftShadow(vec3 ro, vec3 rd, float mint, float maxt, float k) {
  float res = 1.0;
  float t = mint;
  for (int i = 0; i < 40; i++) {
    float h = mapScene(ro + rd * t).dist;
    if (h < 0.0003) return 0.0;
    res = min(res, k * h / max(t, 0.001));
    t += clamp(h, 0.004, 0.25);
    if (t > maxt) break;
  }
  return clamp(res, 0.0, 1.0);
}

vec3 cosinePalette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return a + b * cos(6.2831853 * (c * t + d));
}

vec3 acesToneMap(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 res = uData[0].xy;
  float fovDeg = uData[0].w;
  vec3 camPos = uData[1].xyz;
  vec3 camTarget = uData[2].xyz;
  vec3 camUp = uData[3].xyz;

  int maxSteps = int(uData[4].y + 0.5);
  float detailFactor = max(uData[4].z, 0.25);
  float colorShift = uData[6].w;

  vec3 palA = uData[7].xyz;
  float colorSat = uData[7].w;
  vec3 palB = uData[8].xyz;
  float aoStrength = uData[8].w;
  vec3 palC = uData[9].xyz;
  float shadowSoftness = uData[9].w;
  vec3 palD = uData[10].xyz;
  float glowIntensity = uData[10].w;

  float lightAzimuth = uData[11].x;
  float lightElevation = uData[11].y;
  float lightIntensity = uData[11].z;
  bool shadowEnabled = uData[11].w > 0.5;

  float roughness = clamp(uData[12].x, 0.05, 1.0);
  float metallic = clamp(uData[12].y, 0.0, 1.0);
  float specularStrength = uData[12].z;
  float bgDarkness = uData[12].w;

  vec3 bgBase = uData[13].xyz;
  float fogDensity = uData[13].w;

  float paletteMix = uData[14].x;
  float trapWeight = uData[14].y;
  float rimStrength = uData[14].z;
  float exposure = uData[14].w;

  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;

  vec3 ww = normalize(camTarget - camPos);
  vec3 uu = normalize(cross(ww, camUp));
  vec3 vv = cross(uu, ww);

  float fovScale = tan(radians(fovDeg) * 0.5);
  vec3 rd = normalize(uv.x * fovScale * uu + uv.y * fovScale * vv + ww);

  // Subtle studio gradient backdrop
  float bgGrad = clamp(0.5 + 0.5 * rd.y, 0.0, 1.0);
  vec3 skyCol = mix(bgBase * (1.2 - bgDarkness * 0.7), bgBase * (2.6 - bgDarkness * 1.4) + vec3(0.025, 0.03, 0.045), bgGrad);
  float centerGlow = exp(-2.2 * length(uv));
  skyCol += bgBase * 0.45 * centerGlow;

  float t = 0.0;
  float minDist = 1e6;
  bool hit = false;
  DEHit finalHit = DEHit(100.0, 0.0, vec3(0.0));
  int stepsUsed = 0;

  float maxDist = 28.0;

  for (int i = 0; i < 256; i++) {
    if (i >= maxSteps) break;
    stepsUsed = i;
    vec3 p = camPos + rd * t;
    DEHit h = mapScene(p);
    minDist = min(minDist, h.dist);

    float eps = clamp(0.00045 * t / detailFactor, 0.00004, 0.0045);
    if (h.dist < eps) {
      hit = true;
      finalHit = h;
      break;
    }
    t += h.dist * 0.88;
    if (t > maxDist) break;
  }

  vec3 col = skyCol;

  if (hit) {
    vec3 p = camPos + rd * t;
    float eps = clamp(0.0006 * t / detailFactor, 0.00005, 0.005);
    vec3 n = calcNormal(p, eps);

    // Light direction from azimuth & elevation
    vec3 lightDir = normalize(vec3(
      cos(lightElevation) * sin(lightAzimuth),
      sin(lightElevation),
      cos(lightElevation) * cos(lightAzimuth)
    ));

    // Orbit-trap + spatial palette coloring
    float stepRatio = float(stepsUsed) / float(max(maxSteps, 1));
    float trapScalar = mix(stepRatio, clamp(finalHit.trap * 1.35, 0.0, 1.0), trapWeight);
    vec3 palColor = cosinePalette(trapScalar + colorShift, palA, palB, palC, palD);
    vec3 trapAxisColor = cosinePalette(
      dot(finalHit.trapVec, vec3(0.45, 0.35, 0.2)) + colorShift + 0.25,
      palA, palB, palC, palD
    );
    vec3 baseAlbedo = mix(vec3(0.75), mix(palColor, trapAxisColor, 0.42), paletteMix);

    // Saturation control
    float luma = dot(baseAlbedo, vec3(0.2126, 0.7152, 0.0722));
    baseAlbedo = clamp(mix(vec3(luma), baseAlbedo, colorSat), 0.0, 1.2);

    float ao = calcAO(p, n, aoStrength);
    float diff = max(dot(n, lightDir), 0.0);

    float shadow = 1.0;
    if (shadowEnabled && diff > 0.001) {
      shadow = calcSoftShadow(p + n * eps * 2.5, lightDir, 0.01, 5.5, shadowSoftness);
    }

    // Specular (Blinn-Phong / GGX approximation)
    vec3 halfVec = normalize(lightDir - rd);
    float shininess = mix(140.0, 6.0, roughness * roughness);
    float specNorm = (shininess + 8.0) / 25.1327;
    float spec = pow(max(dot(n, halfVec), 0.0), shininess) * specNorm * 0.22;

    vec3 specTint = mix(vec3(1.0), baseAlbedo, metallic);
    vec3 diffuseAlbedo = baseAlbedo * (1.0 - metallic * 0.65);

    // Key light contribution
    vec3 keyCol = vec3(1.0, 0.96, 0.90) * lightIntensity;
    vec3 direct = (diffuseAlbedo * diff + specTint * spec * specularStrength) * keyCol * shadow;

    // Soft cool hemisphere fill + bounce light
    float skyFill = 0.5 + 0.5 * n.y;
    vec3 fillCol = mix(vec3(0.14, 0.12, 0.10), vec3(0.24, 0.30, 0.42), skyFill);
    vec3 ambient = diffuseAlbedo * fillCol * ao * 0.65;

    // Fresnel Rim lighting
    float fresnel = pow(clamp(1.0 - max(dot(n, -rd), 0.0), 0.0, 1.0), 3.2);
    vec3 rimCol = mix(vec3(0.85, 0.9, 1.0), palColor, 0.45);
    vec3 rim = rimCol * fresnel * rimStrength * (0.3 + 0.7 * ao);

    // Subtle step glow inside crevices
    vec3 glow = palColor * pow(stepRatio, 1.6) * glowIntensity * 1.4;

    col = direct + ambient + rim + glow;

    // Exponential distance fog
    float fogAmount = 1.0 - exp(-t * t * fogDensity * 0.015);
    col = mix(col, skyCol, clamp(fogAmount, 0.0, 1.0));
  } else {
    // Halo edge glow for missed rays passing close to fractal
    float halo = exp(-minDist * 18.0) * glowIntensity * 0.65;
    vec3 haloColor = cosinePalette(colorShift + 0.35, palA, palB, palC, palD);
    col += haloColor * halo;
  }

  col *= exposure;
  col = acesToneMap(col);
  col = pow(col, vec3(1.0 / 2.2));

  fragColor = vec4(col, 1.0);
}
`;
