/** Dégradés : palettes à 3 couleurs, conversions de couleur, presets. */

export type Gradient3 = [string, string, string];
export type GradientStops = [number, number, number];

export const DEFAULT_STOPS: GradientStops = [0, 0.5, 1];

/** Espace de calcul du dégradé. */
export type GradientSpace = "local" | "world" | "radial" | "noise";

export const GRADIENT_SPACE_IDS: Record<GradientSpace, number> = {
  local: 0,
  world: 1,
  radial: 2,
  noise: 3,
};

export const GRADIENT_PRESETS: Gradient3[] = [
  ["#ff2a1a", "#8f0f08", "#000000"],
  ["#a8ff5a", "#2fe0a0", "#18b4ff"],
  ["#b620ff", "#ff5cf0", "#ff2a6d"],
  ["#1c5cff", "#7fb4e8", "#d6e4ee"],
  ["#f2d21b", "#b6e2a0", "#a8d8e0"],
  ["#12a594", "#0a6e63", "#04312c"],
];

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function isHex(s: string): boolean {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s.trim());
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/** Trie les 3 stops (couleur + position) par position croissante. */
export function orderedStops(colors: Gradient3, stops: GradientStops = DEFAULT_STOPS): Array<{ pos: number; color: string }> {
  return [0, 1, 2]
    .map((i) => ({ pos: Math.min(1, Math.max(0, stops[i])), color: colors[i] }))
    .sort((a, b) => a.pos - b.pos);
}

/** Échantillonne la palette (stops par défaut à 0, 0.5, 1). Même formule que le shader. */
export function sampleGradient(colors: Gradient3, t: number, stops: GradientStops = DEFAULT_STOPS): RGB {
  const ordered = orderedStops(colors, stops);
  const c = ordered.map((s) => hexToRgb(s.color));
  const p = ordered.map((s) => s.pos);
  const u = Math.min(1, Math.max(0, t));
  if (u <= p[0]) return c[0];
  if (u >= p[2]) return c[2];
  const [a, b, p0, p1] = u <= p[1] ? [c[0], c[1], p[0], p[1]] : [c[1], c[2], p[1], p[2]];
  const span = p1 - p0;
  const k = span < 1e-6 ? 0 : (u - p0) / span;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Dégradé CSS pour les aperçus d'interface. */
export function stopsToCss(colors: Gradient3, angle = 90, stops: GradientStops = DEFAULT_STOPS): string {
  const ordered = orderedStops(colors, stops);
  return `linear-gradient(${angle}deg, ${ordered.map((s) => `${s.color} ${(s.pos * 100).toFixed(1)}%`).join(", ")})`;
}

export const sameStops = (a: Gradient3, b: Gradient3): boolean =>
  a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
