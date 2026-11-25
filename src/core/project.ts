/** Serializable project types — shared by the store and all exports. */
import type { AnimationSettings } from "./animation";
import type { Gradient3, GradientSpace } from "./gradient";
import type { Directions, View } from "./grid";
import type { Stroke } from "./graph";
import type { GradientBy } from "./path";
import type { MetaballSettings } from "./metaball";

export type RenderMode = "solid" | "metaball";
export type Intersection = "continue" | "restart";

export interface GridSettings {
  /** Cell size at zoom 1, in CSS pixels. */
  size: number;
  show: boolean;
  color: string;
  background: string;
  /** Render resolution multiplier (0.5 → 2). */
  quality: number;
}

export interface ProjectSettings {
  dirs: Directions;
  /** 0 → 100 */
  roundness: number;
  /** Thickness in cells (0.2 → 1). */
  thickness: number;
  renderMode: RenderMode;
  gradientBy: GradientBy;
  space: GradientSpace;
  intersection: Intersection;
  colors: Gradient3;
  animation: AnimationSettings;
  grid: GridSettings;
  metaball: MetaballSettings;
}

export interface ProjectFile {
  app: "gradient-grid-studio";
  version: 1;
  strokes: Stroke[];
  nextId: number;
  settings: ProjectSettings;
  view: View;
}
