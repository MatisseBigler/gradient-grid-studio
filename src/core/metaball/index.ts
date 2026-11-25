/**
 * Metaball mode: each traversed cell becomes a round bead.
 *  - Min thickness → tiny dots; max → beads touch (scalloped edges).
 *  - When a stroke re-visits a cell (same or different), the bead grows:
 *    radius = base radius × √(visits), capped.
 *  - Visits stack as concentric rings: the last stroke is at the center.
 */
import type { Stroke } from "../graph";
import { buildPoints, type GradientBy, type Segment } from "../path";

/** Max bead radius in cells (slightly > 0.5: neighboring beads overlap). */
export const MAX_RADIUS = 0.62;

export interface MetaballSettings {
  /** SDF fusion strength (0 → hard, 1 → very smooth). */
  strength: number;
  /** Influence radius in cells. */
  radius: number;
  /** Fusion threshold. */
  threshold: number;
}

export const DEFAULT_METABALL: MetaballSettings = {
  strength: 0.3,
  radius: 0.6,
  threshold: 0.5,
};

export interface Bead {
  stroke: Stroke;
  seg: Segment;
  /** Radius in cells. */
  radius: number;
}

/** Base radius for a single-visit bead, depending on thickness (0.04 → 1). */
export function baseRadius(thickness: number): number {
  const k = (Math.min(1, Math.max(0.04, thickness)) - 0.04) / 0.96;
  return 0.07 + k * 0.49;
}

/** Largest bead radius for a cell visited `visits` times. */
export function beadRadius(base: number, visits: number): number {
  return Math.min(MAX_RADIUS, base * Math.sqrt(Math.max(1, visits)));
}

/** All beads in the drawing, in drawing order (largest first within a cell). */
export function buildBeads(strokes: Stroke[], by: GradientBy, thickness: number): Bead[] {
  const base = baseRadius(thickness);
  const all: Bead[] = [];
  const visits = new Map<number, number>();
  for (const stroke of strokes) {
    if (!stroke.visible) continue;
    for (const seg of buildPoints(stroke.points, by)) {
      all.push({ stroke, seg, radius: base });
      if (seg.key !== undefined) visits.set(seg.key, (visits.get(seg.key) ?? 0) + 1);
    }
  }
  const seen = new Map<number, number>();
  for (const b of all) {
    const key = b.seg.key;
    if (key === undefined) continue;
    const n = visits.get(key) as number;
    const j = seen.get(key) ?? 0;
    seen.set(key, j + 1);
    b.radius = Math.max(0.02, (beadRadius(base, n) * (n - j)) / n);
  }
  return all;
}
