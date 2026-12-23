/**
 * Grille : coordonnées, snap, caméra.
 * Unité "monde" = 1 cellule. La cellule (x, y) occupe [x, x+1] × [y, y+1],
 * son centre est (x + 0.5, y + 0.5).
 */

export interface Cell {
  x: number;
  y: number;
  active: boolean;
}

export interface Pt {
  x: number;
  y: number;
}

/** Caméra : centre en unités monde, zoom multiplicateur de la taille de cellule. */
export interface View {
  cx: number;
  cy: number;
  zoom: number;
}

export type Directions = 4 | 8;

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 24;

const OFFSET = 32768;
const STRIDE = 65536;

/** Clé numérique unique d'une cellule (|x|, |y| < 32768). */
export const cellKey = (x: number, y: number): number => (x + OFFSET) * STRIDE + (y + OFFSET);
export const keyX = (k: number): number => Math.floor(k / STRIDE) - OFFSET;
export const keyY = (k: number): number => (k % STRIDE) - OFFSET;

export const cellOf = (wx: number, wy: number): Pt => ({ x: Math.floor(wx), y: Math.floor(wy) });

export const inCanvas = (p: Pt, cols: number, rows: number): boolean =>
  p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;

export const clampCell = (p: Pt, cols: number, rows: number): Pt => ({
  x: Math.max(0, Math.min(cols - 1, p.x)),
  y: Math.max(0, Math.min(rows - 1, p.y)),
});

/** Zoom permettant d'afficher tout le canvas imposé avec une marge confortable. */
export function computeFitZoom(
  cols: number,
  rows: number,
  cellPx: number,
  stageW: number,
  stageH: number,
  marginPx = 72
): number {
  const availW = Math.max(120, stageW - marginPx);
  const availH = Math.max(120, stageH - marginPx);
  const raw = Math.min(availW / (cols * cellPx), availH / (rows * cellPx));
  return Math.min(4, Math.max(0.25, Math.round(raw * 100) / 100));
}

export function screenToWorld(
  sx: number,
  sy: number,
  view: View,
  cellPx: number,
  width: number,
  height: number
): Pt {
  const s = cellPx * view.zoom;
  return { x: view.cx + (sx - width / 2) / s, y: view.cy + (sy - height / 2) / s };
}

export function worldToScreen(
  wx: number,
  wy: number,
  view: View,
  cellPx: number,
  width: number,
  height: number
): Pt {
  const s = cellPx * view.zoom;
  return { x: (wx - view.cx) * s + width / 2, y: (wy - view.cy) * s + height / 2 };
}

/** Zoom en gardant fixe le point monde situé sous le curseur. */
export function zoomAt(
  view: View,
  factor: number,
  sx: number,
  sy: number,
  cellPx: number,
  width: number,
  height: number
): View {
  const before = screenToWorld(sx, sy, view, cellPx, width, height);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
  const s = cellPx * zoom;
  return { zoom, cx: before.x - (sx - width / 2) / s, cy: before.y - (sy - height / 2) / s };
}

/**
 * Snap : cellules à parcourir pour aller de `from` (exclu) à `to` (inclus),
 * en n'utilisant que les directions autorisées.
 * - 8 directions : diagonale jusqu'à l'alignement, puis ligne droite.
 * - 4 directions : on avance sur l'axe dominant.
 */
export function snapSteps(from: Pt, to: Pt, dirs: Directions): Pt[] {
  const out: Pt[] = [];
  let x = from.x;
  let y = from.y;
  let guard = 0;
  while ((x !== to.x || y !== to.y) && guard++ < 4096) {
    const dx = to.x - x;
    const dy = to.y - y;
    let sx = Math.sign(dx);
    let sy = Math.sign(dy);
    if (dirs === 4) {
      if (Math.abs(dx) >= Math.abs(dy)) sy = 0;
      else sx = 0;
    }
    x += sx;
    y += sy;
    out.push({ x, y });
  }
  return out;
}
