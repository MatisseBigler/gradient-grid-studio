/**
 * GPU scene: transforms strokes (graph) into compact per-instance arrays.
 * Called only when strokes or shape/gradient settings change (never every frame).
 */
import { DEFAULT_STOPS, GRADIENT_SPACE_IDS, hexToRgb, type GradientSpace, type GradientStops } from "../gradient";
import { bboxOf, type Stroke } from "../graph";
import type { MetaballSettings } from "../metaball";
import { buildSegments, type GradientBy, type Segment } from "../path";
import type { MetaballLayerSettings, RenderMode, SolidSettings } from "../project";

export interface RenderBatch {
  mode: RenderMode;
  /** Instance offset into `instances`. */
  offset: number;
  /** Number of instances in this batch. */
  count: number;
}

export interface Scene {
  /**
   * Per instance (17 floats), ordered strictly by layer Z-order:
   *   0..3:   ax, ay, bx, by
   *   4..7:   t0, t1, paletteRow, cells
   *   8..11:  halfW, roundness (0..1), spaceId, influence
   *   12:     weight (metaball strength / (2 * threshold))
   *   13..16: startMiter.xy, endMiter.xy (0,0 = free endpoint)
   */
  instances: Float32Array;
  count: number;
  /** Total solid instances across all batches. */
  solidCount: number;
  /** Total metaball instances across all batches. */
  metaCount: number;
  /** Consecutive same-mode batches preserving exact layer Z-order. */
  batches: RenderBatch[];
  /** RGBA8 palette texture: 3 columns × `rows` rows (alpha = stop position 0..255). */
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
  stops?: GradientStops;
}

export const FLOATS_PER_INSTANCE = 17;

function segDir(s: Segment): [number, number] {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const l = Math.hypot(dx, dy);
  return l > 1e-6 ? [dx / l, dy / l] : [1, 0];
}

function jointNormal(prev: Segment, curr: Segment): [number, number] {
  const u0 = segDir(prev);
  const u1 = segDir(curr);
  const tx = u0[0] + u1[0];
  const ty = u0[1] + u1[1];
  const tl = Math.hypot(tx, ty);
  if (tl <= 1e-4) return [0, 0];
  return [tx / tl, ty / tl];
}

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
  const stops = stroke.stops ?? d.stops ?? DEFAULT_STOPS;
  return { mode, solid, meta, space, stops };
}

export function buildScene(strokes: Stroke[], defaults: SceneDefaults): Scene {
  const visible = strokes.filter((s) => s.visible && s.points.length > 0);
  const rows = Math.max(1, visible.length);
  const palette = new Uint8Array(3 * rows * 4);

  interface Item {
    mode: RenderMode;
    row: number;
    seg: Segment;
    halfW: number;
    roundness: number;
    spaceId: number;
    influence: number;
    weight: number;
    miter: [number, number, number, number];
  }

  const items: Item[] = [];
  const batches: RenderBatch[] = [];
  const segments: Array<{ stroke: Stroke; segs: Segment[] }> = [];
  let solidCount = 0;
  let metaCount = 0;

  visible.forEach((stroke, row) => {
    const { mode, solid, meta, space, stops } = resolveStrokeSettings(stroke, defaults);
    stroke.colors.forEach((hex, i) => {
      const [r, g, b] = hexToRgb(hex);
      const k = (row * 3 + i) * 4;
      palette[k] = r;
      palette[k + 1] = g;
      palette[k + 2] = b;
      palette[k + 3] = Math.round(Math.min(1, Math.max(0, stops[i])) * 255);
    });

    const spaceId = GRADIENT_SPACE_IDS[space];
    const gradBy = mode === "metaball" ? "path" : solid.gradientBy;
    const segs = buildSegments(stroke.points, gradBy);
    segments.push({ stroke, segs });
    if (segs.length === 0) return;

    const batchStart = items.length;
    if (mode === "metaball") {
      const halfW = meta.thickness * 0.5;
      const infl = Math.max(0.01, meta.influence);
      const weight = (meta.strength / Math.max(0.05, meta.threshold)) * 0.5;
      for (const seg of segs) {
        items.push({
          mode: "metaball",
          row,
          seg,
          halfW,
          roundness: 1,
          spaceId,
          influence: infl,
          weight,
          miter: [0, 0, 0, 0],
        });
      }
      metaCount += segs.length;
    } else {
      const halfW = solid.thickness * 0.5;
      const roundness = solid.roundness / 100;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const mStart: [number, number] = i > 0 ? jointNormal(segs[i - 1], seg) : [0, 0];
        const mEndRaw: [number, number] = i < segs.length - 1 ? jointNormal(seg, segs[i + 1]) : [0, 0];
        const mEnd: [number, number] = mEndRaw[0] === 0 && mEndRaw[1] === 0 ? [0, 0] : [-mEndRaw[0], -mEndRaw[1]];
        items.push({
          mode: "solid",
          row,
          seg,
          halfW,
          roundness,
          spaceId,
          influence: 0,
          weight: 1,
          miter: [mStart[0], mStart[1], mEnd[0], mEnd[1]],
        });
      }
      solidCount += segs.length;
    }

    const last = batches[batches.length - 1];
    if (last && last.mode === mode) {
      last.count += segs.length;
    } else {
      batches.push({ mode, offset: batchStart, count: segs.length });
    }
  });

  const count = items.length;
  const instances = new Float32Array(Math.max(1, count) * FLOATS_PER_INSTANCE);

  let o = 0;
  for (const it of items) {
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
    instances[o++] = it.influence;
    instances[o++] = it.weight;
    instances[o++] = it.miter[0];
    instances[o++] = it.miter[1];
    instances[o++] = it.miter[2];
    instances[o++] = it.miter[3];
  }

  const bb = bboxOf(visible);
  return {
    instances,
    count,
    solidCount,
    metaCount,
    batches,
    palette,
    rows,
    bbox: bb ? [bb.minX, bb.minY, bb.maxX, bb.maxY] : [0, 0, 1, 1],
    segments,
  };
}

export type { GradientSpace };
