/** Serializable project types (JSON) — shared by the store and all exports. */
import type { AnimationSettings } from "./animation";
import type { Gradient3, GradientSpace, GradientStops } from "./gradient";
import type { Directions, View } from "./grid";
import type { Stroke } from "./graph";
import type { MetaballSettings } from "./metaball";
import type { GradientBy } from "./path";

export type RenderMode = "solid" | "metaball";
export type Intersection = "continue" | "restart";

export interface SolidSettings {
  /** 0 → 100 */
  roundness: number;
  /** Thickness in cells (0.04 → 1). */
  thickness: number;
  gradientBy: GradientBy;
}

export interface MetaballLayerSettings extends MetaballSettings {
  /** Thickness in cells (0.04 → 1). */
  thickness: number;
  gradientBy: GradientBy;
}

export const DEFAULT_SOLID: SolidSettings = {
  roundness: 100,
  thickness: 1,
  gradientBy: "path",
};

export interface GridSettings {
  /** Imposed canvas width in cells (optional for legacy project compatibility). */
  cols?: number;
  /** Imposed canvas height in cells (optional for legacy project compatibility). */
  rows?: number;
  /** Cell size at zoom 1, in CSS pixels. */
  size: number;
  show: boolean;
  /** Draw crisp frame border around the imposed canvas. */
  border?: boolean;
  color: string;
  background: string;
  /** Render resolution multiplier (0.5 → 2). */
  quality: number;
}

export interface ProjectSettings {
  dirs: Directions;
  /** Legacy/default roundness (0 → 100). */
  roundness: number;
  /** Legacy/default thickness (0.04 → 1). */
  thickness: number;
  renderMode: RenderMode;
  gradientBy: GradientBy;
  space: GradientSpace;
  intersection: Intersection;
  solid?: SolidSettings;
  metaball: MetaballSettings | MetaballLayerSettings;
  colors: Gradient3;
  stops?: GradientStops;
  animation: AnimationSettings;
  grid: GridSettings;
}

export interface ProjectFile {
  app: "gradient-grid-studio";
  version: 1;
  strokes: Stroke[];
  nextId: number;
  settings: ProjectSettings;
  view: View;
}
