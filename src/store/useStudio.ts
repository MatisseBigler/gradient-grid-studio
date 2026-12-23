"use client";

import { create } from "zustand";
import { DEFAULT_ANIMATION, type AnimationSettings } from "@/core/animation";
import { DEFAULT_STOPS, GRADIENT_PRESETS, type Gradient3, type GradientSpace, type GradientStops } from "@/core/gradient";
import { snapSteps, type Directions, type Pt, type View } from "@/core/grid";
import {
  eraseCells,
  findEndpointStroke,
  hitTest,
  type Stroke,
} from "@/core/graph";
import { cellKey } from "@/core/grid";
import { DEFAULT_METABALL } from "@/core/metaball";
import {
  DEFAULT_SOLID,
  type GridSettings,
  type Intersection,
  type MetaballLayerSettings,
  type ProjectFile,
  type RenderMode,
  type SolidSettings,
} from "@/core/project";

export type Tool = "brush" | "eraser" | "fill" | "move" | "select" | "duplicate";
export type { GridSettings, Intersection, MetaballLayerSettings, ProjectFile, RenderMode, SolidSettings } from "@/core/project";

const DEFAULT_META_LAYER: MetaballLayerSettings = {
  ...DEFAULT_METABALL,
  influence: 0.35,
  thickness: 0.7,
  gradientBy: "path",
};

interface StudioState {
  strokes: Stroke[];
  selection: number[];
  past: Stroke[][];
  future: Stroke[][];
  nextId: number;

  tool: Tool;
  dirs: Directions;
  intersection: Intersection;

  /** Tool/active defaults (also synced with the selected layer). */
  renderMode: RenderMode;
  solid: SolidSettings;
  metaball: MetaballLayerSettings;
  space: GradientSpace;
  colors: Gradient3;
  stops: GradientStops;
  customPresets: Gradient3[];
  animation: AnimationSettings;
  grid: GridSettings;
  view: View;
  panels: Record<string, boolean>;

  // — settings (per-layer when strokes are selected, otherwise tool defaults)
  set: (patch: Partial<StudioState>) => void;
  setGrid: (patch: Partial<GridSettings>) => void;
  setRenderMode: (mode: RenderMode) => void;
  setSolid: (patch: Partial<SolidSettings>) => void;
  setMetaball: (patch: Partial<MetaballLayerSettings>) => void;
  setSpace: (space: GradientSpace) => void;
  setAnimation: (patch: Partial<AnimationSettings>) => void;
  setColors: (colors: Gradient3) => void;
  setStops: (stops: GradientStops) => void;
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
  moveStroke: (id: number, targetId: number, place: "above" | "below") => void;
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
let lastStyleEdit = 0;

const pushHistory = (past: Stroke[][], base: Stroke[]): Stroke[][] => [...past.slice(-(HISTORY_LIMIT - 1)), base];

function syncFromStroke(st: Stroke | undefined, s: StudioState): Partial<StudioState> {
  if (!st) return {};
  return {
    colors: st.colors,
    stops: st.stops ?? s.stops,
    ...(st.renderMode ? { renderMode: st.renderMode } : {}),
    ...(st.solid ? { solid: st.solid } : {}),
    ...(st.metaball ? { metaball: st.metaball } : {}),
    ...(st.space ? { space: st.space } : {}),
  };
}

export const useStudio = create<StudioState>((set, get) => ({
  strokes: [],
  selection: [],
  past: [],
  future: [],
  nextId: 1,

  tool: "brush",
  dirs: 8,
  intersection: "continue",

  renderMode: "solid",
  solid: { ...DEFAULT_SOLID },
  metaball: { ...DEFAULT_META_LAYER },
  space: "local",
  colors: GRADIENT_PRESETS[0],
  stops: [...DEFAULT_STOPS] as GradientStops,
  customPresets: [],
  animation: { ...DEFAULT_ANIMATION },
  grid: { cols: 16, rows: 16, size: 40, show: true, border: true, color: "#d9d9d9", background: "#F4F4F4", quality: 1 },
  view: { cx: 8, cy: 8, zoom: 1 },
  panels: { shape: true, colors: true, animation: true, canvas: true, export: true, layers: true },

  set: (patch) => set(patch),
  setGrid: (patch) =>
    set((s) => {
      const grid = { ...s.grid, ...patch };
      const cols = grid.cols ?? 16;
      const rows = grid.rows ?? 16;
      return {
        grid,
        view: { ...s.view, cx: cols / 2, cy: rows / 2 },
      };
    }),
  setAnimation: (patch) => set((s) => ({ animation: { ...s.animation, ...patch } })),
  setView: (view) =>
    set((s) => {
      const cols = s.grid.cols ?? 16;
      const rows = s.grid.rows ?? 16;
      return {
        view: {
          cx: cols / 2,
          cy: rows / 2,
          zoom: Math.min(4, Math.max(0.25, view.zoom)),
        },
      };
    }),
  togglePanel: (id) => set((s) => ({ panels: { ...s.panels, [id]: !s.panels[id] } })),

  setRenderMode: (mode) => {
    const s = get();
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ renderMode: mode });
      return;
    }
    set({
      renderMode: mode,
      strokes: s.strokes.map((st) => (s.selection.includes(st.id) && !st.locked ? { ...st, renderMode: mode } : st)),
      past: pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  setSolid: (patch) => {
    const s = get();
    const nextSolid: SolidSettings = { ...s.solid, ...patch };
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ solid: nextSolid });
      return;
    }
    const now = Date.now();
    const coalesce = now - lastStyleEdit < 900;
    lastStyleEdit = now;
    set({
      solid: nextSolid,
      strokes: s.strokes.map((st) =>
        s.selection.includes(st.id) && !st.locked
          ? { ...st, solid: { ...(st.solid ?? s.solid), ...patch } }
          : st
      ),
      past: coalesce ? s.past : pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  setMetaball: (patch) => {
    const s = get();
    const nextMeta: MetaballLayerSettings = { ...s.metaball, ...patch };
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ metaball: nextMeta });
      return;
    }
    const now = Date.now();
    const coalesce = now - lastStyleEdit < 900;
    lastStyleEdit = now;
    set({
      metaball: nextMeta,
      strokes: s.strokes.map((st) =>
        s.selection.includes(st.id) && !st.locked
          ? { ...st, metaball: { ...(st.metaball ?? s.metaball), ...patch } }
          : st
      ),
      past: coalesce ? s.past : pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  setSpace: (space) => {
    const s = get();
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ space });
      return;
    }
    set({
      space,
      strokes: s.strokes.map((st) => (s.selection.includes(st.id) && !st.locked ? { ...st, space } : st)),
      past: pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  setColors: (colors) => {
    const s = get();
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ colors });
      return;
    }
    const now = Date.now();
    const coalesce = now - lastStyleEdit < 900;
    lastStyleEdit = now;
    set({
      colors,
      strokes: s.strokes.map((st) => (s.selection.includes(st.id) && !st.locked ? { ...st, colors } : st)),
      past: coalesce ? s.past : pushHistory(s.past, s.strokes),
      future: [],
    });
  },

  setStops: (stops) => {
    const s = get();
    const next: GradientStops = [
      Math.min(1, Math.max(0, stops[0])),
      Math.min(1, Math.max(0, stops[1])),
      Math.min(1, Math.max(0, stops[2])),
    ];
    const targets = s.strokes.filter((st) => s.selection.includes(st.id) && !st.locked);
    if (targets.length === 0) {
      set({ stops: next });
      return;
    }
    const now = Date.now();
    const coalesce = now - lastStyleEdit < 900;
    lastStyleEdit = now;
    set({
      stops: next,
      strokes: s.strokes.map((st) => (s.selection.includes(st.id) && !st.locked ? { ...st, stops: next } : st)),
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
            ...syncFromStroke(ep.stroke, s),
          });
        } else {
          set({ selection: [activeId], ...syncFromStroke(ep.stroke, s) });
        }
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
        {
          id,
          name: `Tracé ${id}`,
          points: [{ x, y }],
          colors: s.colors,
          stops: [...s.stops] as GradientStops,
          visible: true,
          locked: false,
          renderMode: s.renderMode,
          solid: { ...s.solid },
          metaball: { ...s.metaball },
          space: s.space,
        },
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
    set({
      strokes: s.strokes.map((q) => (q.id === hit.id ? { ...q, colors: s.colors, stops: [...s.stops] as GradientStops } : q)),
      selection: [hit.id],
    });
  },

  selectAt: (x, y, additive) => {
    const s = get();
    const hit = hitTest(s.strokes, x, y);
    if (!hit) {
      if (!additive) set({ selection: [] });
      return;
    }
    const nextSel = additive
      ? s.selection.includes(hit.id)
        ? s.selection.filter((i) => i !== hit.id)
        : [...s.selection, hit.id]
      : [hit.id];
    set({ selection: nextSel, ...(!hit.locked ? syncFromStroke(hit, s) : {}) });
  },

  selectRect: (x0, y0, x1, y1, additive) => {
    const s = get();
    const [minX, maxX] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [minY, maxY] = [Math.min(y0, y1), Math.max(y0, y1)];
    const inside = s.strokes
      .filter((q) => q.visible && q.points.some((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY))
      .map((q) => q.id);
    const nextSel = additive ? [...new Set([...s.selection, ...inside])] : inside;
    const last = s.strokes.find((q) => q.id === nextSel[nextSel.length - 1]);
    set({ selection: nextSel, ...syncFromStroke(last, s) });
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
        .map((q) => ({ ...q, id: nextId, name: `Tracé ${nextId++}`, points: q.points.map((p) => ({ ...p })) }));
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
      name: `Tracé ${id++}`,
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
    const nextSel = s.selection.filter((i) => alive.has(i));
    const active = prev.find((q) => q.id === nextSel[nextSel.length - 1]);
    set({
      strokes: prev,
      past: s.past.slice(0, -1),
      future: [s.strokes, ...s.future].slice(0, HISTORY_LIMIT),
      selection: nextSel,
      ...syncFromStroke(active, s),
    });
  },

  redo: () => {
    const s = get();
    if (s.future.length === 0) return;
    const next = s.future[0];
    const alive = new Set(next.map((q) => q.id));
    const nextSel = s.selection.filter((i) => alive.has(i));
    const active = next.find((q) => q.id === nextSel[nextSel.length - 1]);
    set({
      strokes: next,
      future: s.future.slice(1),
      past: pushHistory(s.past, s.strokes),
      selection: nextSel,
      ...syncFromStroke(active, s),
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
  moveStroke: (id, targetId, place) => {
    if (id === targetId) return;
    const s = get();
    const moving = s.strokes.find((q) => q.id === id);
    if (!moving) return;
    const rest = s.strokes.filter((q) => q.id !== id);
    const tIdx = rest.findIndex((q) => q.id === targetId);
    if (tIdx < 0) return;
    const insertAt = place === "above" ? tIdx + 1 : tIdx;
    const next = [...rest.slice(0, insertAt), moving, ...rest.slice(insertAt)];
    if (next.every((q, i) => q.id === s.strokes[i].id)) return;
    set({ strokes: next, past: pushHistory(s.past, s.strokes), future: [] });
  },
  selectStroke: (id, additive) =>
    set((s) => {
      const nextSel = additive
        ? s.selection.includes(id)
          ? s.selection.filter((i) => i !== id)
          : [...s.selection, id]
        : [id];
      const st = s.strokes.find((q) => q.id === nextSel[nextSel.length - 1]);
      return { selection: nextSel, ...syncFromStroke(st, s) };
    }),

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
        roundness: s.solid.roundness,
        thickness: s.renderMode === "metaball" ? s.metaball.thickness : s.solid.thickness,
        renderMode: s.renderMode,
        gradientBy: s.renderMode === "metaball" ? s.metaball.gradientBy : s.solid.gradientBy,
        space: s.space,
        intersection: s.intersection,
        solid: s.solid,
        metaball: s.metaball,
        colors: s.colors,
        stops: s.stops,
        animation: s.animation,
        grid: s.grid,
      },
      view: s.view,
    };
  },

  loadProject: (p) => {
    if (p?.app !== "gradient-grid-studio" || !Array.isArray(p.strokes)) throw new Error("Fichier de projet invalide");
    const st = p.settings;
    const solid: SolidSettings = st.solid ?? {
      roundness: st.roundness ?? DEFAULT_SOLID.roundness,
      thickness: st.thickness ?? DEFAULT_SOLID.thickness,
      gradientBy: st.gradientBy ?? DEFAULT_SOLID.gradientBy,
    };
    const metaball: MetaballLayerSettings = {
      ...DEFAULT_META_LAYER,
      ...(st.metaball ?? {}),
      thickness: (st.metaball as MetaballLayerSettings | undefined)?.thickness ?? st.thickness ?? DEFAULT_META_LAYER.thickness,
      gradientBy: (st.metaball as MetaballLayerSettings | undefined)?.gradientBy ?? st.gradientBy ?? DEFAULT_META_LAYER.gradientBy,
    };
    const stops: GradientStops = st.stops ?? [...DEFAULT_STOPS] as GradientStops;
    const strokes: Stroke[] = p.strokes.map((q) => ({
      ...q,
      stops: q.stops ?? [...stops] as GradientStops,
      renderMode: q.renderMode ?? st.renderMode ?? "solid",
      solid: q.solid ?? { ...solid },
      metaball: q.metaball ?? { ...metaball },
      space: q.space ?? st.space ?? "local",
    }));
    const cols = st.grid.cols ?? 16;
    const rows = st.grid.rows ?? 16;
    set({
      dirs: st.dirs === 4 ? 4 : 8,
      intersection: st.intersection,
      renderMode: st.renderMode,
      solid,
      metaball,
      space: st.space,
      colors: st.colors,
      stops,
      animation: st.animation,
      grid: { ...st.grid, cols, rows, border: st.grid.border ?? true },
      strokes,
      nextId: p.nextId ?? strokes.reduce((m, q) => Math.max(m, q.id), 0) + 1,
      view: { cx: cols / 2, cy: rows / 2, zoom: p.view?.zoom ?? 1 },
      selection: [],
      past: [],
      future: [],
    });
  },
}));
