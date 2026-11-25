/**
 * GPU scene: transforms strokes (graph) into compact arrays.
 * Called only when the drawing or shape settings change (never per frame).
 */
import { hexToRgb } from "../gradient";
import { bboxOf, type Stroke } from "../graph";
import { buildBeads } from "../metaball";
import { buildSegments, type GradientBy, type Segment } from "../path";
import type { RenderMode } from "../project";

export interface Scene {
  /** Per instance: ax, ay, bx, by, t0, t1, palette row, cell mode, radius (0 = global thickness). */
  instances: Float32Array;
  count: number;
  /** Palette texture RGBA8: 3 columns × `rows` rows. */
  palette: Uint8Array;
  rows: number;
  /** minx, miny, maxx, maxy */
  bbox: [number, number, number, number];
  /** RGBA32F data texture for metaball fullscreen pass: 3 columns × count rows.
   *  Col 0: ax, ay, bx, by
   *  Col 1: t0, t1, paletteRow, cells
   *  Col 2: radius, 0, 0, 0
   */
  segTex: Float32Array | null;
}

export interface SceneOptions {
  gradientBy: GradientBy;
  /** In metaball mode, each cell becomes a bead whose radius depends on thickness and visits. */
  mode?: RenderMode;
  thickness?: number;
}

export const FLOATS_PER_INSTANCE = 9;
export const SEG_TEX_COLS = 3;

interface Item {
  stroke: Stroke;
  seg: Segment;
  radius: number;
}

export function buildScene(strokes: Stroke[], opts: SceneOptions): Scene {
  const visible = strokes.filter((s) => s.visible && s.points.length > 0);
  const row = new Map<Stroke, number>(visible.map((s, i) => [s, i]));
  const isMetaball = opts.mode === "metaball";
  const items: Item[] = isMetaball
    ? buildBeads(visible, opts.gradientBy, opts.thickness ?? 1)
    : visible.flatMap((stroke) => buildSegments(stroke.points, opts.gradientBy).map((seg) => ({ stroke, seg, radius: 0 })));

  const count = items.length;
  const instances = new Float32Array(Math.max(1, count) * FLOATS_PER_INSTANCE);
  const rows = Math.max(1, visible.length);
  const palette = new Uint8Array(3 * rows * 4);
  visible.forEach((stroke, r) => {
    stroke.colors.forEach((hex, i) => {
      const [red, green, blue] = hexToRgb(hex);
      const k = (r * 3 + i) * 4;
      palette[k] = red;
      palette[k + 1] = green;
      palette[k + 2] = blue;
      palette[k + 3] = 255;
    });
  });

  let o = 0;
  for (const { stroke, seg: s, radius } of items) {
    instances[o++] = s.ax;
    instances[o++] = s.ay;
    instances[o++] = s.bx;
    instances[o++] = s.by;
    instances[o++] = s.t0;
    instances[o++] = s.t1;
    instances[o++] = row.get(stroke) as number;
    instances[o++] = s.cells;
    instances[o++] = radius;
  }

  // Build data texture for metaball fullscreen pass
  let segTex: Float32Array | null = null;
  if (isMetaball && count > 0) {
    // 3 texels per bead, 4 floats per texel = 12 floats per row
    segTex = new Float32Array(count * SEG_TEX_COLS * 4);
    for (let i = 0; i < count; i++) {
      const base = i * SEG_TEX_COLS * 4;
      const instBase = i * FLOATS_PER_INSTANCE;
      // Col 0: ax, ay, bx, by
      segTex[base + 0] = instances[instBase + 0];
      segTex[base + 1] = instances[instBase + 1];
      segTex[base + 2] = instances[instBase + 2];
      segTex[base + 3] = instances[instBase + 3];
      // Col 1: t0, t1, paletteRow, cells
      segTex[base + 4] = instances[instBase + 4];
      segTex[base + 5] = instances[instBase + 5];
      segTex[base + 6] = instances[instBase + 6];
      segTex[base + 7] = instances[instBase + 7];
      // Col 2: radius, 0, 0, 0
      segTex[base + 8] = instances[instBase + 8];
      segTex[base + 9] = 0;
      segTex[base + 10] = 0;
      segTex[base + 11] = 0;
    }
  }

  const bb = bboxOf(visible);
  return {
    instances,
    count,
    palette,
    rows,
    bbox: bb ? [bb.minX, bb.minY, bb.maxX, bb.maxY] : [0, 0, 1, 1],
    segTex,
  };
}
