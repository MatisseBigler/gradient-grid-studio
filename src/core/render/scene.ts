/**
 * GPU scene: transforms strokes (graph) into compact per-instance arrays.
 * Called only when strokes or shape/gradient settings change (never every frame).
 */
import { GRADIENT_SPACE_IDS, hexToRgb, type GradientSpace } from "../gradient";
import { bboxOf, type Stroke } from "../graph";
import type { MetaballSettings } from "../metaball";
import { buildSegments, type GradientBy, type Segment } from "../path";
import type { MetaballLayerSettings, RenderMode, SolidSettings } from "../project";

export interface Scene {
  /**
   * Per instance (13 floats):
   *   0..3:  ax, ay, bx, by
   *   4..7:  t0, t1, paletteRow, cells
   *   8..11: halfW, roundness (0..1), spaceId, influence
   *   12:    weight (metaball strength / (2 * threshold))
   */
  instances: Float32Array;
  count: number;
  /** Number of solid instances at the start of `instances`. */
  solidCount: number;
  /** Number of metaball instances following `solidCount`. */
  metaCount: number;
  /** RGBA8 palette texture: 3 columns × `rows` rows. */
  palette: Uint8Array;
  rows: number;
  /** minx, miny, maxx, maxy */
  bbox: [number, number, number, number];
  /** Segments (useful for SVG / tests). */
  segments: Array<{ stroke: Stroke; segs: Segment[] }>;
}

export interface SceneDefaults {
  mode: RenderMode;
  solid: SolidSettings;
  metaball: MetaballLayerSettings | (MetaballSettings & { thickness?: number; gradientBy?: GradientBy });
  space: GradientSpace;
}

export const FLOATS_PER_INSTANCE = 13;

export function resolveStrokeSettings(stroke: Stroke, d: SceneDefaults) {
  const mode = stroke.renderMode ?? d.mode;
  const solid: SolidSettings = stroke.solid ?? d.solid;
  const meta: MetaballLayerSettings = stroke.metaball ?? {
    thickness: d.metaball.thickness ?? d.solid.thickness,
    gradientBy: d.metaball.gradientBy ?? d.solid.gradientBy,
    strength: d.metaball.strength,
    influence: d.metaball.influence,
    threshold: d.metaball.threshold,
  };
  const space = stroke.space ?? d.space;
  return { mode, solid, meta, space };
}

export function buildScene(strokes: Stroke[], defaults: SceneDefaults): Scene {
  const visible = strokes.filter((s) => s.visible && s.points.length > 0);
  const rows = Math.max(1, visible.length);
  const palette = new Uint8Array(3 * rows * 4);

  const solidItems: Array<{ row: number; seg: Segment; halfW: number; roundness: number; spaceId: number }> = [];
  const metaItems: Array<{ row: number; seg: Segment; halfW: number; spaceId: number; influence: number; weight: number }> = [];
  const segments: Array<{ stroke: Stroke; segs: Segment[] }> = [];

  visible.forEach((stroke, row) => {
    stroke.colors.forEach((hex, i) => {
      const [r, g, b] = hexToRgb(hex);
      const k = (row * 3 + i) * 4;
      palette[k] = r;
      palette[k + 1] = g;
      palette[k + 2] = b;
      palette[k + 3] = 255;
    });

    const { mode, solid, meta, space } = resolveStrokeSettings(stroke, defaults);
    const spaceId = GRADIENT_SPACE_IDS[space];
    const gradBy = mode === "metaball" ? meta.gradientBy : solid.gradientBy;
    // Use continuous segments in both Solid and Metaball modes so gradients flow smoothly.
    const segs = buildSegments(stroke.points, gradBy);
    segments.push({ stroke, segs });

    if (mode === "metaball") {
      const halfW = meta.thickness * 0.5;
      const infl = Math.max(0.01, meta.influence);
      const weight = (meta.strength / Math.max(0.05, meta.threshold)) * 0.5;
      for (const seg of segs) {
        metaItems.push({ row, seg, halfW, spaceId, influence: infl, weight });
      }
    } else {
      const halfW = solid.thickness * 0.5;
      const roundness = solid.roundness / 100;
      for (const seg of segs) {
        solidItems.push({ row, seg, halfW, roundness, spaceId });
      }
    }
  });

  const solidCount = solidItems.length;
  const metaCount = metaItems.length;
  const count = solidCount + metaCount;
  const instances = new Float32Array(Math.max(1, count) * FLOATS_PER_INSTANCE);

  let o = 0;
  for (const it of solidItems) {
    const s = it.seg;
    instances[o++] = s.ax;
    instances[o++] = s.ay;
    instances[o++] = s.bx;
    instances[o++] = s.by;
    instances[o++] = s.t0;
    instances[o++] = s.t1;
    instances[o++] = it.row;
    instances[o++] = s.cells;
    instances[o++] = it.halfW;
    instances[o++] = it.roundness;
    instances[o++] = it.spaceId;
    instances[o++] = 0;
    instances[o++] = 1;
  }
  for (const it of metaItems) {
    const s = it.seg;
    instances[o++] = s.ax;
    instances[o++] = s.ay;
    instances[o++] = s.bx;
    instances[o++] = s.by;
    instances[o++] = s.t0;
    instances[o++] = s.t1;
    instances[o++] = it.row;
    instances[o++] = s.cells;
    instances[o++] = it.halfW;
    instances[o++] = 1;
    instances[o++] = it.spaceId;
    instances[o++] = it.influence;
    instances[o++] = it.weight;
  }

  const bb = bboxOf(visible);
  return {
    instances,
    count,
    solidCount,
    metaCount,
    palette,
    rows,
    bbox: bb ? [bb.minX, bb.minY, bb.maxX, bb.maxY] : [0, 0, 1, 1],
    segments,
  };
}

export type { GradientSpace };
