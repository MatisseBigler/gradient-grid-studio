/** Shaders GLSL ES 3.00 (WebGL2) : grille, formes SDF instanciées, résolution metaball. */

export const FULLSCREEN_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;      // taille du framebuffer en pixels
uniform vec2 uCam;      // centre de la vue en unités monde
uniform float uPPU;     // pixels par unité monde
vec2 worldFromFrag(vec2 fc) {
  return uCam + vec2(fc.x - 0.5 * uRes.x, (uRes.y - fc.y) - 0.5 * uRes.y) / uPPU;
}
`;

/** Fond + grille infinie. */
export const GRID_FS = `${COMMON}
uniform vec3 uBg;
uniform vec3 uGridColor;
uniform float uShowGrid;
out vec4 outColor;
void main() {
  vec2 w = worldFromFrag(gl_FragCoord.xy);
  vec3 col = uBg;
  if (uShowGrid > 0.5 && uPPU > 5.0) {
    vec2 g = abs(fract(w - 0.5) - 0.5) / fwidth(w);
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    float fade = clamp((uPPU - 5.0) / 14.0, 0.0, 1.0);
    // Lignes principales tous les 5 cellules.
    vec2 w5 = w / 5.0;
    vec2 g5 = abs(fract(w5 - 0.5) - 0.5) / fwidth(w5);
    float major = 1.0 - min(min(g5.x, g5.y), 1.0);
    col = mix(col, uGridColor, clamp(line * 0.55 + major * 0.45, 0.0, 1.0) * fade);
  }
  outColor = vec4(col, 1.0);
}`;

/** Fonctions partagées : dégradé, animation, bruit. */
const GRADIENT_GLSL = `
uniform sampler2D uPalette;   // 3 × nbTracés
uniform float uTime;
uniform int uSpace;           // 0 local, 1 monde, 2 radial, 3 bruit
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

float baseT(float tPath, vec2 w) {
  if (uSpace == 1) {
    return (w.x - uBBox.x) / max(uBBox.z - uBBox.x, 1e-3);
  } else if (uSpace == 2) {
    vec2 c = 0.5 * (uBBox.xy + uBBox.zw);
    float r = 0.5 * length(uBBox.zw - uBBox.xy);
    return length(w - c) / max(r, 1e-3);
  } else if (uSpace == 3) {
    return tPath + (vnoise(vec3(w * 0.45, 3.7)) - 0.5) * 0.9;
  }
  return tPath;
}

float animT(float t, vec2 w) {
  float sp = uAnimP.x, it = uAnimP.y, dir = uAnimP.z, fr = uAnimP.w;
  float tt = t * fr;
  if (uAnim == 1) {                       // Flow : le dégradé avance dans le chemin
    tt -= uTime * sp * dir;
  } else if (uAnim == 2) {                // Pulse : le dégradé se contracte / se dilate
    float k = 1.0 + it * 0.85 * sin(uTime * sp * 6.2831853);
    tt = (0.5 + (t - 0.5) * k) * fr;
  } else if (uAnim == 3) {                // Liquid : ondulation fluide + flux lent
    tt -= uTime * sp * dir * 0.35;
    tt += it * (0.14 * sin(w.x * 1.7 * fr + uTime * sp * 4.0 * dir)
              + 0.14 * sin(w.y * 1.3 * fr - uTime * sp * 3.0 * dir)
              + 0.10 * sin((w.x + w.y) * 0.9 + uTime * sp * 2.0));
  } else if (uAnim == 4) {                // Noise Drift : bruit animé
    tt += it * 1.4 * (vnoise(vec3(w * 0.35 * fr, uTime * sp * 0.6 * dir)) - 0.5);
  }
  return tt;
}

float wrapT(float tt) {
  if (uLoop > 0.5) {                      // miroir sans couture
    float m = mod(tt, 2.0);
    return m > 1.0 ? 2.0 - m : m;
  }
  return fract(tt);                       // dents de scie
}

vec3 paletteColor(float row, float t) {
  int r = int(row + 0.5);
  vec3 c0 = texelFetch(uPalette, ivec2(0, r), 0).rgb;
  vec3 c1 = texelFetch(uPalette, ivec2(1, r), 0).rgb;
  vec3 c2 = texelFetch(uPalette, ivec2(2, r), 0).rgb;
  return t < 0.5 ? mix(c0, c1, t * 2.0) : mix(c1, c2, (t - 0.5) * 2.0);
}

vec3 shade(float row, float tPath, vec2 w) {
  float t = baseT(tPath, w);
  float tt = animT(t, w);
  if (uAnim == 0) tt = t;
  vec3 c = paletteColor(row, uAnim == 0 ? clamp(tt, 0.0, 1.0) : wrapT(tt));
  if (uAnim == 5) {                       // Breathing : saturation + contraste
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

/** Une forme (segment épaissi) = un quad instancié. */
export const SHAPE_VS = `${COMMON}
layout(location = 0) in vec2 aCorner;       // coins du quad : (-1|1, -1|1)
layout(location = 1) in vec4 aSeg;          // ax, ay, bx, by
layout(location = 2) in vec4 aGrad;         // t0, t1, ligne de palette, mode cellule
layout(location = 3) in float aRad;         // rayon propre (billes metaball) ou 0
uniform float uHalfW;     // demi-épaisseur
uniform float uPad;       // marge de génération autour de la forme
out vec2 vLocal;
out float vLen;
out vec4 vGrad;
out vec2 vWorld;
out vec2 vMid;
out vec2 vDir;
out float vHalfW;
void main() {
  vec2 a = aSeg.xy, b = aSeg.zw;
  vec2 d = b - a;
  float len = length(d);
  vec2 u = len > 1e-6 ? d / len : vec2(1.0, 0.0);
  vec2 v = vec2(-u.y, u.x);
  float along = mix(-uPad, len + uPad, aCorner.x * 0.5 + 0.5);
  float across = aCorner.y * uPad;
  vec2 world = a + u * along + v * across;
  vLocal = vec2(along, across);
  vLen = len;
  vGrad = aGrad;
  vWorld = world;
  vMid = 0.5 * (a + b);
  vDir = u;
  vHalfW = aRad > 0.0 ? aRad : uHalfW;
  vec2 px = (world - uCam) * uPPU;
  gl_Position = vec4(px.x * 2.0 / uRes.x, -px.y * 2.0 / uRes.y, 0.0, 1.0);
}`;

const SDF_GLSL = `
float pathT(vec2 local, float len, vec4 g, vec2 world, vec2 mid, vec2 dir) {
  if (g.w < 0.0) return clamp(dot(world - mid, dir) / (-g.w) + 0.5, 0.0, 1.0);   // cellule isolée
  float x = len > 1e-5 ? clamp(local.x / len, 0.0, 1.0) : 0.0;
  if (g.w > 0.5) return fract(x * g.w + 0.5);                                    // un dégradé par cellule
  return mix(g.x, g.y, x);                                                        // dégradé du segment / du chemin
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

/** Mode strict : union de boîtes arrondies, alpha antialiasé par fwidth. */
export const SOLID_FS = `${COMMON}${GRADIENT_GLSL}${SDF_GLSL}
uniform float uRoundness;
in vec2 vLocal;
in float vLen;
in vec4 vGrad;
in vec2 vWorld;
in vec2 vMid;
in vec2 vDir;
in float vHalfW;
out vec4 outColor;
void main() {
  float d = shapeSdf(vLocal, vLen, vHalfW, uRoundness);
  float aa = max(fwidth(d), 1e-5);
  float alpha = clamp(0.5 - d / aa, 0.0, 1.0);
  if (alpha <= 0.0) discard;
  float tPath = pathT(vLocal, vLen, vGrad, vWorld, vMid, vDir);
  vec3 col = shade(vGrad.z, tPath, vWorld);
  outColor = vec4(col * alpha, alpha);
}`;

/**
 * Metaball fullscreen pass: evaluates SDF for all beads using smooth-min
 * fusion (smin). Each bead is packed as 3 texels in a RGBA32F data texture:
 *   texel 0 (col 0): ax, ay, bx, by
 *   texel 1 (col 1): t0, t1, paletteRow, cells
 *   texel 2 (col 2): radius, 0, 0, 0
 * The shader reads all beads, computes per-pixel SDF, fuses them with smin,
 * and shades using the closest bead's gradient.
 */
export const METABALL_FS = `${COMMON}${GRADIENT_GLSL}
uniform sampler2D uSegTex;      // RGBA32F, width = 3, height = segCount
uniform int uSegCount;
uniform float uSminK;           // fusion smoothness (from metaball.strength)
uniform float uHalfW;

// Smooth minimum (polynomial — fast & smooth)
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 1e-6);
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}

out vec4 outColor;

void main() {
  vec2 w = worldFromFrag(gl_FragCoord.xy);
  float dMin = 1e6;
  float tBest = 0.0;
  float rowBest = 0.0;
  // Evaluate SDF for every bead and smooth-min them together
  for (int i = 0; i < uSegCount; i++) {
    vec4 seg  = texelFetch(uSegTex, ivec2(0, i), 0);  // ax, ay, bx, by
    vec4 grad = texelFetch(uSegTex, ivec2(1, i), 0);  // t0, t1, row, cells
    vec4 extra = texelFetch(uSegTex, ivec2(2, i), 0);  // radius, 0, 0, 0
    float radius = extra.x;
    if (radius <= 0.0) radius = uHalfW;

    // Bead SDF: circle at the cell center (midpoint of a→b offset by +0.5)
    vec2 a = seg.xy + 0.5;
    vec2 b = seg.zw + 0.5;
    vec2 center = 0.5 * (a + b);
    float d = length(w - center) - radius;

    // Early skip: too far to influence
    if (d > dMin + uSminK * 3.0 + 0.5) continue;

    float prevMin = dMin;
    dMin = smin(dMin, d, uSminK);

    // Track closest bead for gradient
    if (d < prevMin) {
      tBest = grad.x;    // t0: position along the path
      rowBest = grad.z;   // palette row
    }
  }

  // Anti-alias
  float aa = max(fwidth(dMin), 1e-5);
  float alpha = clamp(0.5 - dMin / aa, 0.0, 1.0);
  if (alpha <= 0.0) discard;

  vec3 col = shade(rowBest, tBest, w);
  outColor = vec4(col * alpha, alpha);
}`;
