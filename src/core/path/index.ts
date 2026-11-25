/**
 * Chemins : un tracé est une suite ordonnée de cellules (un chemin du graphe).
 * On le décompose en segments droits maximaux, chacun portant ses bornes de
 * dégradé [t0, t1] calculées sur la longueur CUMULÉE du chemin entier.
 * C'est ce qui fait circuler la couleur dans un tube unique (A → B → C → D).
 */
import { cellKey, type Pt } from "../grid";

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
  /** Clé de la cellule (billes metaball) ; absent pour les billes intermédiaires des diagonales. */
  key?: number;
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
 * Mode metaball : une « bille » par cellule (segment minuscule orienté dans le sens du tracé).
 * Les pas diagonaux reçoivent une bille intermédiaire pour que la ligne reste continue.
 */
export function buildPoints(points: Pt[], by: GradientBy): Segment[] {
  const n = points.length;
  const cum = cumulativeLengths(points);
  const total = cum[n - 1] || 1;
  // t par cellule : chemin = position cumulée, segment = 0 → 1 le long de chaque segment droit.
  const t: number[] = new Array(n).fill(0);
  if (by === "path") for (let i = 0; i < n; i++) t[i] = cum[i] / total;
  if (by === "segment") {
    const seen: boolean[] = new Array(n).fill(false);
    for (const [s, e] of computeRuns(points)) {
      for (let i = s; i <= e; i++) {
        if (seen[i]) continue;
        seen[i] = true;
        t[i] = e === s ? 0 : (i - s) / (e - s);
      }
    }
  }
  const out: Segment[] = [];
  const bead = (cx: number, cy: number, dx: number, dy: number, tt: number, step: number, key?: number) => {
    const e = 0.001;
    out.push({
      ax: cx - dx * e,
      ay: cy - dy * e,
      bx: cx + dx * e,
      by: cy + dy * e,
      t0: tt,
      t1: tt,
      cells: by === "cell" ? -Math.max(1, step) : 0,
      key,
    });
  };
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const l = Math.hypot(dx, dy);
    dx = l > 1e-9 ? dx / l : 1;
    dy = l > 1e-9 ? dy / l : 0;
    const step = i < n - 1 ? Math.hypot(next.x - points[i].x, next.y - points[i].y) : 1;
    bead(points[i].x + 0.5, points[i].y + 0.5, dx, dy, t[i], step, cellKey(points[i].x, points[i].y));
    if (i < n - 1 && points[i + 1].x !== points[i].x && points[i + 1].y !== points[i].y) {
      const sx = Math.sign(points[i + 1].x - points[i].x);
      const sy = Math.sign(points[i + 1].y - points[i].y);
      const m = Math.SQRT1_2;
      bead((points[i].x + points[i + 1].x) / 2 + 0.5, (points[i].y + points[i + 1].y) / 2 + 0.5, sx * m, sy * m, (t[i] + t[i + 1]) / 2, step);
    }
  }
  return out;
}
