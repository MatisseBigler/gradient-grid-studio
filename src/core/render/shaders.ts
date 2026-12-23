/** GLSL ES 3.00 (WebGL2) shaders: infinite grid, instanced SDF shapes, metaball field & resolve. */

export const FULLSCREEN_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;      // framebuffer size in pixels
uniform vec2 uCam;      // view center in world units
uniform float uPPU;     // pixels per world unit
uniform vec2 uCanvasSize; // imposed canvas size in world units (<=0 = unbounded)
vec2 worldFromFrag(vec2 fc) {
  return uCam + vec2(fc.x - 0.5 * uRes.x, (uRes.y - fc.y) - 0.5 * uRes.y) / uPPU;
}
float canvasClipAlpha(vec2 w) {
  if (uCanvasSize.x <= 0.0 || uCanvasSize.y <= 0.0) return 1.0;
  vec2 d = max(vec2(0.0) - w, w - uCanvasSize);
  float distPx = max(d.x, d.y) * uPPU;
  return clamp(0.5 - distPx, 0.0, 1.0);
}
`;

/** Background + bounded canvas grid. */
export const GRID_FS = `${COMMON}
uniform vec3 uBg;
uniform vec3 uWorkspaceBg;
uniform vec3 uGridColor;
uniform float uShowGrid;
uniform float uShowBorder;
out vec4 outColor;
void main() {
  vec2 w = worldFromFrag(gl_FragCoord.xy);
  bool bounded = uCanvasSize.x > 0.0 && uCanvasSize.y > 0.0;
  if (bounded) {
    vec2 halfSize = 0.5 * uCanvasSize;
    vec2 q = abs(w - halfSize) - halfSize;
    float dist = max(q.x, q.y) * uPPU;
    float inside = clamp(0.5 - dist, 0.0, 1.0);

    vec3 canvasCol = uBg;
    if (uShowGrid > 0.5 && uPPU > 5.0) {
      vec2 g = abs(fract(w - 0.5) - 0.5) / fwidth(w);
      float line = 1.0 - min(min(g.x, g.y), 1.0);
      float fade = clamp((uPPU - 5.0) / 14.0, 0.0, 1.0);
      vec2 w4 = w / 4.0;
      vec2 g4 = abs(fract(w4 - 0.5) - 0.5) / fwidth(w4);
      float major = 1.0 - min(min(g4.x, g4.y), 1.0);
      canvasCol = mix(canvasCol, uGridColor, clamp(line * 0.55 + major * 0.45, 0.0, 1.0) * fade);
    }

    // Soft ambient shadow outside the imposed canvas + crisp 2px ink border
    float shadow = exp(-max(dist, 0.0) * 0.09) * 0.10;
    vec3 outsideCol = mix(uWorkspaceBg, vec3(0.086, 0.086, 0.102), shadow);
    vec3 col = mix(outsideCol, canvasCol, inside);
    if (uShowBorder > 0.5) {
      float border = clamp(1.5 - abs(dist), 0.0, 1.0);
      col = mix(col, vec3(0.086, 0.086, 0.102), border);
    }
    outColor = vec4(col, 1.0);
    return;
  }

  vec3 col = uBg;
  if (uShowGrid > 0.5 && uPPU > 5.0) {
    vec2 g = abs(fract(w - 0.5) - 0.5) / fwidth(w);
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    float fade = clamp((uPPU - 5.0) / 14.0, 0.0, 1.0);
    vec2 w5 = w / 5.0;
    vec2 g5 = abs(fract(w5 - 0.5) - 0.5) / fwidth(w5);
    float major = 1.0 - min(min(g5.x, g5.y), 1.0);
    col = mix(col, uGridColor, clamp(line * 0.55 + major * 0.45, 0.0, 1.0) * fade);
  }
  outColor = vec4(col, 1.0);
}`;

/** Shared functions: gradient, animation, procedural noise. */
const GRADIENT_GLSL = `
uniform sampler2D uPalette;   // 3 × strokeCount
uniform float uTime;
uniform vec4 uBBox;           // minx, miny, maxx, maxy
uniform int uAnim;            // 0 none, 1 flow, 2 pulse, 3 liquid, 4 noise, 5 breathing
uniform vec4 uAnimP;          // speed, intensity, direction, frequency
uniform float uLoop;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i), n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0)), n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1)), n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1)), n111 = hash31(i + vec3(1,1,1));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}

float baseT(float tPath, vec2 w, int space) {
  if (space == 1) {
    return (w.x - uBBox.x) / max(uBBox.z - uBBox.x, 1e-3);
  } else if (space == 2) {
    vec2 c = 0.5 * (uBBox.xy + uBBox.zw);
    float r = 0.5 * length(uBBox.zw - uBBox.xy);
    return length(w - c) / max(r, 1e-3);
  } else if (space == 3) {
    return tPath + (vnoise(vec3(w * 0.45, 3.7)) - 0.5) * 0.9;
  }
  return tPath;
}

float animT(float t, vec2 w) {
  float sp = uAnimP.x, it = uAnimP.y, dir = uAnimP.z, fr = uAnimP.w;
  float tt = t * fr;
  if (uAnim == 1) {                       // Flow
    tt -= uTime * sp * dir;
  } else if (uAnim == 2) {                // Pulse
    float k = 1.0 + it * 0.85 * sin(uTime * sp * 6.2831853);
    tt = (0.5 + (t - 0.5) * k) * fr;
  } else if (uAnim == 3) {                // Liquid
    tt -= uTime * sp * dir * 0.35;
    tt += it * (0.14 * sin(w.x * 1.7 * fr + uTime * sp * 4.0 * dir)
              + 0.14 * sin(w.y * 1.3 * fr - uTime * sp * 3.0 * dir)
              + 0.10 * sin((w.x + w.y) * 0.9 + uTime * sp * 2.0));
  } else if (uAnim == 4) {                // Noise Drift
    tt += it * 1.4 * (vnoise(vec3(w * 0.35 * fr, uTime * sp * 0.6 * dir)) - 0.5);
  }
  return tt;
}

float wrapT(float tt) {
  if (uLoop > 0.5) {                      // seamless mirror
    float m = mod(tt, 2.0);
    return m > 1.0 ? 2.0 - m : m;
  }
  return fract(tt);                       // sawtooth
}

vec3 paletteColor(float row, float t) {
  int r = int(row + 0.5);
  vec4 a = texelFetch(uPalette, ivec2(0, r), 0);
  vec4 b = texelFetch(uPalette, ivec2(1, r), 0);
  vec4 c = texelFetch(uPalette, ivec2(2, r), 0);
  // Tri des 3 stops par position (stockée dans le canal alpha).
  if (a.a > b.a) { vec4 tmp = a; a = b; b = tmp; }
  if (b.a > c.a) { vec4 tmp = b; b = c; c = tmp; }
  if (a.a > b.a) { vec4 tmp = a; a = b; b = tmp; }
  if (t <= a.a) return a.rgb;
  if (t >= c.a) return c.rgb;
  if (t <= b.a) return mix(a.rgb, b.rgb, (t - a.a) / max(b.a - a.a, 1e-4));
  return mix(b.rgb, c.rgb, (t - b.a) / max(c.a - b.a, 1e-4));
}

vec3 shade(float row, float tPath, vec2 w, int space) {
  float t = baseT(tPath, w, space);
  float tt = animT(t, w);
  if (uAnim == 0) tt = t;
  vec3 c = paletteColor(row, uAnim == 0 ? clamp(tt, 0.0, 1.0) : wrapT(tt));
  if (uAnim == 5) {                       // Breathing
    float k = 0.5 + 0.5 * sin(uTime * uAnimP.x * 3.1415926);
    float sat = 1.0 + uAnimP.y * (k - 0.5) * 1.6;
    float con = 1.0 + uAnimP.y * (0.5 - k) * 0.7;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(l), c, clamp(sat, 0.0, 2.5));
    c = clamp((c - 0.5) * con + 0.5, 0.0, 1.0);
  }
  return c;
}
`;

/** One shape (thickened segment) = one instanced quad with per-layer style. */
export const SHAPE_VS = `${COMMON}
layout(location = 0) in vec2 aCorner;       // quad corners: (-1|1, -1|1)
layout(location = 1) in vec4 aSeg;          // ax, ay, bx, by
layout(location = 2) in vec4 aGrad;         // t0, t1, palette row, cell mode
layout(location = 3) in vec4 aStyle;        // halfW, roundness, spaceId, influence
layout(location = 4) in float aWeight;      // metaball strength/(2*threshold)
layout(location = 5) in vec4 aMiter;        // startNormal.xy, endNormal.xy
uniform float uAaPad;                       // antialiasing margin (2 / ppu)
out vec2 vLocal;
out float vLen;
out vec4 vGrad;
out vec4 vStyle;
out float vWeight;
out vec2 vWorld;
out vec2 vMid;
out vec2 vDir;
out vec4 vMiter;
out vec4 vSeg;
void main() {
  vec2 a = aSeg.xy, b = aSeg.zw;
  vec2 d = b - a;
  float len = length(d);
  vec2 u = len > 1e-6 ? d / len : vec2(1.0, 0.0);
  vec2 v = vec2(-u.y, u.x);
  float extA = 0.0;
  if (dot(aMiter.xy, aMiter.xy) > 0.25) {
    float c = dot(u, aMiter.xy);
    float s = sqrt(max(0.0, 1.0 - c * c));
    extA = min(aStyle.x * 2.6, aStyle.x * s / max(c, 0.25));
  }
  float extB = 0.0;
  if (dot(aMiter.zw, aMiter.zw) > 0.25) {
    float c = dot(-u, aMiter.zw);
    float s = sqrt(max(0.0, 1.0 - c * c));
    extB = min(aStyle.x * 2.6, aStyle.x * s / max(c, 0.25));
  }
  float pad = aStyle.x + aStyle.w + uAaPad;
  float along = mix(-(pad + extA), len + pad + extB, aCorner.x * 0.5 + 0.5);
  float across = aCorner.y * pad;
  vec2 world = a + u * along + v * across;
  vLocal = vec2(along, across);
  vLen = len;
  vGrad = aGrad;
  vStyle = aStyle;
  vWeight = aWeight;
  vWorld = world;
  vMid = 0.5 * (a + b);
  vDir = u;
  vMiter = aMiter;
  vSeg = aSeg;
  vec2 px = (world - uCam) * uPPU;
  gl_Position = vec4(px.x * 2.0 / uRes.x, -px.y * 2.0 / uRes.y, 0.0, 1.0);
}`;

const SDF_GLSL = `
float pathT(vec2 local, float len, vec4 g, vec2 world, vec2 mid, vec2 dir) {
  if (g.w < 0.0) return clamp(dot(world - mid, dir) / (-g.w) + 0.5, 0.0, 1.0);
  float x = len > 1e-5 ? clamp(local.x / len, 0.0, 1.0) : 0.0;
  if (g.w > 0.5) return fract(x * g.w + 0.5);
  return mix(g.x, g.y, x);
}
float sdRoundBox(vec2 p, vec2 h, float r) {
  vec2 q = abs(p) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float shapeSdf(vec2 local, float len, float halfW, float roundness) {
  vec2 p = vec2(local.x - 0.5 * len, local.y);
  return sdRoundBox(p, vec2(0.5 * len + halfW, halfW), halfW * roundness);
}
`;

/** Strict solid mode: mitered ribbon at low roundness → smooth rounded tube at roundness 100. */
export const SOLID_FS = `${COMMON}${GRADIENT_GLSL}${SDF_GLSL}
in vec2 vLocal;
in float vLen;
in vec4 vGrad;
in vec4 vStyle;
in float vWeight;
in vec2 vWorld;
in vec2 vMid;
in vec2 vDir;
in vec4 vMiter;
in vec4 vSeg;
out vec4 outColor;
void main() {
  float hw = vStyle.x;
  float r = vStyle.y;
  float dRound = shapeSdf(vLocal, vLen, hw, r);
  float d = dRound;
  bool hasStart = dot(vMiter.xy, vMiter.xy) > 0.25;
  bool hasEnd = dot(vMiter.zw, vMiter.zw) > 0.25;
  if (r < 0.999 && (hasStart || hasEnd)) {
    float seam = 0.45 / max(uPPU, 1.0);
    float dSide = abs(vLocal.y) - hw;
    float dStart = hasStart ? (-dot(vWorld - vSeg.xy, vMiter.xy) - seam) : -(vLocal.x + hw);
    float dEnd = hasEnd ? (-dot(vWorld - vSeg.zw, vMiter.zw) - seam) : (vLocal.x - (vLen + hw));
    float dRibbon = max(dSide, max(dStart, dEnd));
    // Limite d'onglet pour éviter les pointes infinies sur les virages très serrés
    float miterLimit = hw * 2.6;
    if (hasStart) dRibbon = max(dRibbon, -(vLocal.x + miterLimit));
    if (hasEnd) dRibbon = max(dRibbon, vLocal.x - (vLen + miterLimit));
    d = mix(dRibbon, dRound, r);
  }
  float aa = max(fwidth(d), 1e-5);
  float alpha = clamp(0.5 - d / aa, 0.0, 1.0) * canvasClipAlpha(vWorld);
  if (alpha <= 0.0) discard;
  float tPath = pathT(vLocal, vLen, vGrad, vWorld, vMid, vDir);
  vec3 col = shade(vGrad.z, tPath, vWorld, int(vStyle.z + 0.5));
  outColor = vec4(col * alpha, alpha);
}`;

/** Metaball pass 1: smooth cubic Hermite field & weighted color (additive blend). */
export const FIELD_FS = `${COMMON}${GRADIENT_GLSL}${SDF_GLSL}
in vec2 vLocal;
in float vLen;
in vec4 vGrad;
in vec4 vStyle;
in float vWeight;
in vec2 vWorld;
in vec2 vMid;
in vec2 vDir;
out vec4 outColor;
void main() {
  float d = shapeSdf(vLocal, vLen, vStyle.x, 1.0);
  float infl = max(vStyle.w, 0.01);
  float w = clamp(0.5 - 0.5 * d / infl, 0.0, 1.0);
  float g = w * w * (3.0 - 2.0 * w);
  if (g <= 0.0) discard;
  float tPath = pathT(vLocal, vLen, vGrad, vWorld, vMid, vDir);
  vec3 col = shade(vGrad.z, tPath, vWorld, int(vStyle.z + 0.5));
  float fw = g * vWeight;
  outColor = vec4(col * fw, fw);
}`;

/** Metaball pass 2: threshold normalized field + smooth edge AA. */
export const RESOLVE_FS = `${COMMON}
uniform sampler2D uField;
out vec4 outColor;
void main() {
  vec4 acc = texelFetch(uField, ivec2(gl_FragCoord.xy), 0);
  float F = acc.a;
  float aa = max(fwidth(F), 1e-4);
  vec2 w = worldFromFrag(gl_FragCoord.xy);
  float alpha = clamp((F - 0.5) / aa + 0.5, 0.0, 1.0) * canvasClipAlpha(w);
  if (alpha <= 0.0) discard;
  vec3 col = acc.rgb / max(acc.a, 1e-5);
  outColor = vec4(col * alpha, alpha);
}`;
