"use client";

import { create } from "zustand";
import { DEFAULT_ANIMATION, type AnimationSettings } from "@/core/animation";
import { GRADIENT_PRESETS, type Gradient3, type GradientSpace } from "@/core/gradient";
import { snapSteps, type Directions, type Pt, type View } from "@/core/grid";
import {
  eraseCells,
  findEndpointStroke,
  hitTest,
  type Stroke,
} from "@/core/graph";
import { cellKey } from "@/core/grid";
import type { GradientBy } from "@/core/path";
import { DEFAULT_METABALL, type MetaballSettings } from "@/core/metaball";
import type { GridSettings, Intersection, ProjectFile, RenderMode } from "@/core/project";

export type Tool = "brush" | "eraser" | "fill" | "move" | "select" | "duplicate";
export type { GridSettings, Intersection, ProjectFile, RenderMode } from "@/core/project";

interface StudioState {
  strokes: Stroke[];
  selection: number[];
  past: Stroke[][];
  future: Stroke[][];
  nextId: number;

  tool: Tool;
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
  customPresets: Gradient3[];
  animation: AnimationSettings;
  metaball: MetaballSettings;
  grid: GridSettings;
  view: View;
  panels: Record<string, boolean>;

  // — settings
  set: (patch: Partial<StudioState>) => void;
  setGrid: (patch: Partial<GridSettings>) => void;
  setAnimation: (patch: Partial<AnimationSettings>) => void;
  setMetaball: (patch: Partial<MetaballSettings>) => void;
  setColors: (colors: Gradient3) => void;
  addPreset: () => void;
  togglePanel: (id: string) => void;
  setView: (v: View) => void;

  // — gestures
  beginGesture: () => void;
  endGesture: () => void;
  startBrush: (x: number, y: number) => void;
  extendBrush: (x: number, y: number) => void;
  eraseAt: (cells: Pt[]) => void;
  fillAt: (x: number, y: number) => void;
  selectAt: (x: number, y: number, additive: boolean) => void;
  selectRect: (x0: number, y0: number, x1: number, y1: number, additive: boolean) => void;
  startMove: (x: number, y: number, duplicate: boolean) => boolean;
  moveGesture: (dx: number, dy: number) => void;

  // — actions
  duplicateSelection: () => void;
  deleteSelection: () => void;
  selectAll: () => void;
  undo: () => void;
  redo: () => void;
  toggleVisible: (id: number) => void;
  toggleLock: (id: number) => void;
  selectStroke: (id: number, additive: boolean) => void;
  clearAll: () => void;
  serialize: () => ProjectFile;
  loadProject: (p: ProjectFile) => void;
}

const HISTORY_LIMIT = 120;

// Non-reactive gesture state.
let gestureBase: Stroke[] | null = null;
let activeId: number | null = null;
let moveIds: Set<number> = new Set();
const moveOrigin = new Map<number, Stroke>();
let lastColorEdit = 0;

const pushHistory = (past: Stroke[][], base: Stroke[]): Stroke[][] => [...past.slice(-(HISTORY_LIMIT - 1)), base];

export const useStudio = create<StudioState>((set, get) => ({
  strokes: [],
  selection: [],
  past: [],
  future: [],
  nextId: 1,

  tool: "brush",
  dirs: 8,
  roundness: 100,
  thickness: 1,
  renderMode: "solid",
  gradientBy: "path",
  space: "local",
  intersection: "continue",
  colors: GRADIENT_PRESETS[0],
  customPresets: [],
  animation: { ...DEFAULT_ANIMATION },
  metaball: { ...DEFAULT_METABALL },
  grid: { size: 48, show: true, color: "#d9d9d9", background: "#F4F4F4", quality: 1 },
  view: { cx: 0, cy: 0, zoom: 1 },
  panels: { shape: true, colors: true, animation: false, canvas: false, layers: true },

  set: (patch) => set(patch),
  setGrid: (patch) => set((s) => ({ grid: { ...s.grid, ...patch } })),
  setAnimation: (patch) => set((s) => ({ animation: { ...s.animation, ...patch } })),
  setMetaball: (patch) => set((s) => ({ metaball: { ...s.metaball, ...patch } })),
  setView: (view) => set({ view }),
  togglePanel: (id) => set((s) => ({ panels: { ...s.panels, [id]: !s.panels[id] } })),

  setColors: (colors) => {
    const s = get();
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ colors });
      return;
    }
    const now = Date.now();
    const coalesce = now - lastColorEdit < 900;
    lastColorEdit = now;
    set({
      colors,
      strokes: s.strokes.map((st) => (s.selection.includes(st.id) && !st.locked ? { ...st, colors } : st)),
      past: coalesce ? s.past : pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  addPreset: () => set((s) => ({ customPresets: [...s.customPresets, s.colors] })),

  beginGesture: () => {
    gestureBase = get().strokes;
  },
  endGesture: () => {
    const s = get();
    if (gestureBase && gestureBase !== s.strokes) {
      set({ past: pushHistory(s.past, gestureBase), future: [] });
    }
    gestureBase = null;
    activeId = null;
    moveIds = new Set();
    moveOrigin.clear();
  },

  startBrush: (x, y) => {
    const s = get();
    if (s.intersection === "continue") {
      const ep = findEndpointStroke(s.strokes, x, y);
      if (ep) {
        activeId = ep.stroke.id;
        if (ep.atStart) {
          set({
            strokes: s.strokes.map((st) => (st.id === activeId ? { ...st, points: [...st.points].reverse() } : st)),
            selection: [activeId],
          });
        } else set({ selection: [activeId] });
        return;
      }
    }
    const id = s.nextId;
    activeId = id;
    set({
      nextId: id + 1,
      selection: [id],
      strokes: [
        ...s.strokes,
        { id, name: `Stroke ${id}`, points: [{ x, y }], colors: s.colors, visible: true, locked: false },
      ],
    });
  },

  extendBrush: (x, y) => {
    const s = get();
    if (activeId === null) return;
    const st = s.strokes.find((q) => q.id === activeId);
    if (!st || st.points.length === 0) return;
    const pts = st.points.slice();
    const steps = snapSteps(pts[pts.length - 1], { x, y }, s.dirs);
    if (steps.length === 0) return;
    for (const step of steps) {
      const n = pts.length;
      if (n >= 2 && pts[n - 2].x === step.x && pts[n - 2].y === step.y) pts.pop();
      else pts.push(step);
    }
    set({ strokes: s.strokes.map((q) => (q.id === st.id ? { ...q, points: pts } : q)) });
  },

  eraseAt: (cells) => {
    const s = get();
    const keys = new Set(cells.map((c) => cellKey(c.x, c.y)));
    let id = s.nextId;
    const res = eraseCells(s.strokes, keys, () => id++);
    if (!res.changed) return;
    const alive = new Set(res.strokes.map((q) => q.id));
    set({ strokes: res.strokes, nextId: id, selection: s.selection.filter((i) => alive.has(i)) });
  },

  fillAt: (x, y) => {
    const s = get();
    const hit = hitTest(s.strokes, x, y);
    if (!hit || hit.locked) return;
    set({ strokes: s.strokes.map((q) => (q.id === hit.id ? { ...q, colors: s.colors } : q)), selection: [hit.id] });
  },

  selectAt: (x, y, additive) => {
    const s = get();
    const hit = hitTest(s.strokes, x, y);
    if (!hit) {
      if (!additive) set({ selection: [] });
      return;
    }
    if (additive) {
      set({
        selection: s.selection.includes(hit.id) ? s.selection.filter((i) => i !== hit.id) : [...s.selection, hit.id],
      });
    } else set({ selection: [hit.id] });
    if (!hit.locked) set({ colors: hit.colors });
  },

  selectRect: (x0, y0, x1, y1, additive) => {
    const s = get();
    const [minX, maxX] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [minY, maxY] = [Math.min(y0, y1), Math.max(y0, y1)];
    const inside = s.strokes
      .filter((q) => q.visible && q.points.some((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY))
      .map((q) => q.id);
    set({ selection: additive ? [...new Set([...s.selection, ...inside])] : inside });
  },

  startMove: (x, y, duplicate) => {
    const s = get();
    const hit = hitTest(s.strokes, x, y);
    let ids = s.selection;
    if (hit && !s.selection.includes(hit.id)) ids = [hit.id];
    ids = ids.filter((id) => s.strokes.some((q) => q.id === id && !q.locked));
    if (ids.length === 0) return false;
    gestureBase = gestureBase ?? s.strokes;
    let strokes = s.strokes;
    let nextId = s.nextId;
    if (duplicate) {
      const copies = s.strokes
        .filter((q) => ids.includes(q.id))
        .map((q) => ({ ...q, id: nextId, name: `Stroke ${nextId++}`, points: q.points.map((p) => ({ ...p })) }));
      strokes = [...s.strokes, ...copies];
      ids = copies.map((c) => c.id);
    }
    moveIds = new Set(ids);
    moveOrigin.clear();
    for (const q of strokes) if (moveIds.has(q.id)) moveOrigin.set(q.id, q);
    set({ strokes, nextId, selection: ids });
    return true;
  },

  moveGesture: (dx, dy) => {
    const s = get();
    set({
      strokes: s.strokes.map((q) => {
        const o = moveOrigin.get(q.id);
        return o ? { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } : q;
      }),
    });
  },

  duplicateSelection: () => {
    const s = get();
    const src = s.strokes.filter((q) => s.selection.includes(q.id));
    if (src.length === 0) return;
    let id = s.nextId;
    const copies = src.map((q) => ({
      ...q,
      id,
      name: `Stroke ${id++}`,
      locked: false,
      points: q.points.map((p) => ({ x: p.x + 1, y: p.y + 1 })),
    }));
    set({
      strokes: [...s.strokes, ...copies],
      nextId: id,
      selection: copies.map((c) => c.id),
      past: pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  deleteSelection: () => {
    const s = get();
    const sel = new Set(s.selection);
    const strokes = s.strokes.filter((q) => !sel.has(q.id) || q.locked);
    if (strokes.length === s.strokes.length) return;
    set({ strokes, selection: [], past: pushHistory(s.past, s.strokes), future: [] });
  },

  selectAll: () => set((s) => ({ selection: s.strokes.filter((q) => q.visible).map((q) => q.id) })),

  undo: () => {
    const s = get();
    if (s.past.length === 0) return;
    const prev = s.past[s.past.length - 1];
    const alive = new Set(prev.map((q) => q.id));
    set({
      strokes: prev,
      past: s.past.slice(0, -1),
      future: [s.strokes, ...s.future].slice(0, HISTORY_LIMIT),
      selection: s.selection.filter((i) => alive.has(i)),
    });
  },

  redo: () => {
    const s = get();
    if (s.future.length === 0) return;
    const next = s.future[0];
    const alive = new Set(next.map((q) => q.id));
    set({
      strokes: next,
      future: s.future.slice(1),
      past: pushHistory(s.past, s.strokes),
      selection: s.selection.filter((i) => alive.has(i)),
    });
  },

  toggleVisible: (id) => {
    const s = get();
    set({
      strokes: s.strokes.map((q) => (q.id === id ? { ...q, visible: !q.visible } : q)),
      past: pushHistory(s.past, s.strokes),
      future: [],
    });
  },
  toggleLock: (id) => {
    const s = get();
    set({
      strokes: s.strokes.map((q) => (q.id === id ? { ...q, locked: !q.locked } : q)),
      past: pushHistory(s.past, s.strokes),
      future: [],
    });
  },
  selectStroke: (id, additive) =>
    set((s) => ({
      selection: additive
        ? s.selection.includes(id)
          ? s.selection.filter((i) => i !== id)
          : [...s.selection, id]
        : [id],
    })),

  clearAll: () => {
    const s = get();
    if (s.strokes.length === 0) return;
    set({ strokes: [], selection: [], past: pushHistory(s.past, s.strokes), future: [] });
  },

  serialize: () => {
    const s = get();
    return {
      app: "gradient-grid-studio",
      version: 1,
      strokes: s.strokes,
      nextId: s.nextId,
      settings: {
        dirs: s.dirs,
        roundness: s.roundness,
        thickness: s.thickness,
        renderMode: s.renderMode,
        gradientBy: s.gradientBy,
        space: s.space,
        intersection: s.intersection,
        colors: s.colors,
        animation: s.animation,
        metaball: s.metaball,
        grid: s.grid,
      },
      view: s.view,
    };
  },

  loadProject: (p) => {
    if (p?.app !== "gradient-grid-studio" || !Array.isArray(p.strokes)) throw new Error("Invalid project file");
    set({
      ...p.settings,
      metaball: p.settings.metaball ?? { ...DEFAULT_METABALL },
      strokes: p.strokes,
      nextId: p.nextId ?? p.strokes.reduce((m, q) => Math.max(m, q.id), 0) + 1,
      view: p.view ?? { cx: 0, cy: 0, zoom: 1 },
      selection: [],
      past: [],
      future: [],
    });
  },
}));
