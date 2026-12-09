/**
 * Référence CPU du moteur SDF (le shader GPU implémente la même formule).
 * Chaque segment de tracé est une boîte arrondie orientée :
 *   - demi-largeur = w (épaisseur / 2)
 *   - extrémités prolongées de w
 *   - rayon des coins = w × roundness  (0 → carré, 1 → capsule parfaite)
 */
import type { Segment } from "../path";

export function sdRoundBox(px: number, py: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Distance signée d'un point monde à un segment épaissi. */
export function sdSegment(seg: Segment, px: number, py: number, w: number, roundness: number): number {
  const dx = seg.bx - seg.ax;
  const dy = seg.by - seg.ay;
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-9 ? dx / len : 1;
  const uy = len > 1e-9 ? dy / len : 0;
  const rx = px - seg.ax;
  const ry = py - seg.ay;
  const along = rx * ux + ry * uy - len / 2;
  const across = -rx * uy + ry * ux;
  return sdRoundBox(along, across, len / 2 + w, w, w * Math.min(1, Math.max(0, roundness)));
}

/** SDF de toute la scène : union stricte (min) — utile pour picking et tests. */
export function sdScene(segs: Segment[], px: number, py: number, w: number, roundness: number): number {
  let d = Infinity;
  for (const s of segs) d = Math.min(d, sdSegment(s, px, py, w, roundness));
  return d;
}

/** Union lisse polynomiale (smin) : base du lissage des contours. */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
