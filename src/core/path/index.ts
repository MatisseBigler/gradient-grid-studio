/**
 * Chemins : un tracé est une suite ordonnée de cellules (un chemin du graphe).
 * On le décompose en segments droits maximaux, chacun portant ses bornes de
 * dégradé [t0, t1] calculées sur la longueur CUMULÉE du chemin entier.
 * C'est ce qui fait circuler la couleur dans un tube unique (A → B → C → D).
 */
import type { Pt } from "../grid";

export type GradientBy = "segment" | "cell" | "path";

export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  t0: number;
  t1: number;
  /**
   * > 0 : nombre de pas du segment, le dégradé repart à chaque cellule (mode « Cellule »).
   * < 0 : cellule isolée (metaball), valeur = −longueur d'un pas.
   * 0   : dégradé normal de t0 à t1.
   */
  cells: number;
}

/** Longueurs cumulées le long des points (diagonale = √2). */
export function cumulativeLengths(points: Pt[]): number[] {
  const cum: number[] = new Array(points.length);
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) acc += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cum[i] = acc;
  }
  return cum;
}

export function pathLength(points: Pt[]): number {
  const c = cumulativeLengths(points);
  return c.length ? c[c.length - 1] : 0;
}

/** Indices [début, fin] des segments droits maximaux. */
export function computeRuns(points: Pt[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  const n = points.length;
  if (n < 2) return runs;
  let start = 0;
  let dx = Math.sign(points[1].x - points[0].x);
  let dy = Math.sign(points[1].y - points[0].y);
  for (let i = 2; i < n; i++) {
    const sx = Math.sign(points[i].x - points[i - 1].x);
    const sy = Math.sign(points[i].y - points[i - 1].y);
    if (sx !== dx || sy !== dy) {
      runs.push([start, i - 1]);
      start = i - 1;
      dx = sx;
      dy = sy;
    }
  }
  runs.push([start, n - 1]);
  return runs;
}

/** Segments GPU d'un tracé, selon le mode « dégradé par ». */
export function buildSegments(points: Pt[], by: GradientBy): Segment[] {
  const n = points.length;
  if (n === 0) return [];
  const cx = (p: Pt) => p.x + 0.5;
  const cy = (p: Pt) => p.y + 0.5;
  if (n === 1) {
    return [{ ax: cx(points[0]), ay: cy(points[0]), bx: cx(points[0]), by: cy(points[0]), t0: 0, t1: 0, cells: 0 }];
  }
  const cum = cumulativeLengths(points);
  const total = cum[n - 1] || 1;
  return computeRuns(points).map(([s, e]) => ({
    ax: cx(points[s]),
    ay: cy(points[s]),
    bx: cx(points[e]),
    by: cy(points[e]),
    t0: by === "path" ? cum[s] / total : 0,
    t1: by === "path" ? cum[e] / total : 1,
    cells: by === "cell" ? e - s : 0,
  }));
}

/**
 * Mode metaball : chaque cellule est une « bille » (segment minuscule orienté dans le sens du tracé).
 * Le champ de toutes les billes s'additionne : deux traits qui se croisent épaississent le tracé.
 */
export function buildPoints(points: Pt[], by: GradientBy): Segment[] {
  const n = points.length;
  const cum = cumulativeLengths(points);
  const total = cum[n - 1] || 1;
  // t par cellule pour le mode « segment » : 0 → 1 le long de chaque segment droit.
  const segT: number[] = new Array(n).fill(-1);
  if (by === "segment") {
    for (const [s, e] of computeRuns(points)) {
      for (let i = s; i <= e; i++) if (segT[i] < 0) segT[i] = e === s ? 0 : (i - s) / (e - s);
    }
  }
  const out: Segment[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const l = Math.hypot(dx, dy);
    if (l > 1e-9) {
      dx /= l;
      dy /= l;
    } else {
      dx = 1;
      dy = 0;
    }
    const cx = points[i].x + 0.5;
    const cy = points[i].y + 0.5;
    const e = 0.001;
    const step = i < n - 1 ? Math.hypot(next.x - points[i].x, next.y - points[i].y) : 1;
    const t = by === "path" ? cum[i] / total : by === "segment" ? Math.max(0, segT[i]) : 0;
    out.push({
      ax: cx - dx * e,
      ay: cy - dy * e,
      bx: cx + dx * e,
      by: cy + dy * e,
      t0: t,
      t1: t,
      cells: by === "cell" ? -Math.max(1, step) : 0,
    });
  }
  return out;
}
