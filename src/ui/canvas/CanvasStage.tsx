"use client";

import { useEffect, useRef, useState } from "react";
import { cellOf, clampCell, inCanvas, screenToWorld, snapSteps, type Pt } from "@/core/grid";
import { computeRuns } from "@/core/path";
import { GradientRenderer } from "@/core/render/renderer";
import { buildScene } from "@/core/render/scene";
import { useStudio, type Tool } from "@/store/useStudio";

type Mode = "none" | "draw" | "erase" | "move" | "marquee";

const CURSORS: Record<Tool, string> = {
  brush: "crosshair",
  eraser: "crosshair",
  fill: "cell",
  select: "default",
  move: "grab",
  duplicate: "copy",
};

/** Décale le centre visuel vers la gauche sur desktop pour ne pas passer sous les panneaux à droite. */
function stageShiftX(cw: number): number {
  if (cw < 768) return 0;
  return Math.min(156, Math.max(0, cw * 0.14));
}

/**
 * Calcule le prochain pas 8 directions depuis `from` vers la position monde `(wx, wy)`
 * avec une zone morte et des secteurs diagonaux élargis (15°–75°) pour éviter les escaliers.
 */
function pickDiagonalStep(from: Pt, wx: number, wy: number): Pt | null {
  const dx = wx - (from.x + 0.5);
  const dy = wy - (from.y + 0.5);
  if (Math.hypot(dx, dy) < 0.62) return null;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  // tan(15°) ≈ 0.268 : la diagonale couvre 60° (15°→75°), les cardinaux 30°.
  if (ady <= adx * 0.268) return { x: from.x + Math.sign(dx), y: from.y };
  if (adx <= ady * 0.268) return { x: from.x, y: from.y + Math.sign(dy) };
  return { x: from.x + Math.sign(dx), y: from.y + Math.sign(dy) };
}

/** Projeta le point cible sur un rayon exact en 4 ou 8 directions, borné au canvas. */
function snapRay(from: Pt, to: Pt, dirs: 4 | 8, cols: number, rows: number): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx === 0 && ady === 0) return from;
  const ratio = Math.min(adx, ady) / Math.max(adx, ady);
  let sx = 0;
  let sy = 0;
  let steps = 0;
  if (dirs === 4 || ratio < 0.4142) {
    if (adx >= ady) {
      sx = Math.sign(dx);
      steps = adx;
    } else {
      sy = Math.sign(dy);
      steps = ady;
    }
  } else {
    sx = Math.sign(dx);
    sy = Math.sign(dy);
    steps = Math.round((adx + ady) / 2);
  }
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < steps; i++) {
    const nx = x + sx;
    const ny = y + sy;
    if (!inCanvas({ x: nx, y: ny }, cols, rows)) break;
    x = nx;
    y = ny;
  }
  return { x, y };
}

export function CanvasStage() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const tool = useStudio((s) => s.tool);

  useEffect(() => {
    const wrap = wrapRef.current as HTMLDivElement;
    const glCanvas = glRef.current as HTMLCanvasElement;
    const overlay = overlayRef.current as HTMLCanvasElement;
    let renderer: GradientRenderer;
    try {
      renderer = new GradientRenderer(glCanvas);
    } catch (e) {
      setError(e instanceof Error ? e.message : "WebGL2 indisponible");
      return;
    }
    const octx = overlay.getContext("2d") as CanvasRenderingContext2D;

    let cw = 1;
    let ch = 1;
    let dpr = 1;
    let dirty = true;
    let raf = 0;
    const t0 = performance.now();

    const effectiveCam = (s: ReturnType<typeof useStudio.getState>) => {
      const cols = s.grid.cols ?? 16;
      const rows = s.grid.rows ?? 16;
      const k = s.grid.size * s.view.zoom;
      return {
        cols,
        rows,
        view: {
          cx: cols / 2 + stageShiftX(cw) / k,
          cy: rows / 2,
          zoom: s.view.zoom,
        },
      };
    };

    // ---- Dimensionnement
    const resize = () => {
      cw = Math.max(1, wrap.clientWidth);
      ch = Math.max(1, wrap.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const q = useStudio.getState().grid.quality;
      glCanvas.width = Math.round(cw * dpr * q);
      glCanvas.height = Math.round(ch * dpr * q);
      overlay.width = Math.round(cw * dpr);
      overlay.height = Math.round(ch * dpr);
      dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    // ---- Scène GPU : reconstruite seulement quand le dessin ou le style d'un calque change.
    const syncScene = () => {
      const s = useStudio.getState();
      renderer.setScene(
        buildScene(s.strokes, {
          mode: s.renderMode,
          solid: s.solid,
          metaball: s.metaball,
          space: s.space,
          stops: s.stops,
        })
      );
    };
    syncScene();
    let prev = useStudio.getState();
    const unsub = useStudio.subscribe((s) => {
      if (
        s.strokes !== prev.strokes ||
        s.renderMode !== prev.renderMode ||
        s.solid !== prev.solid ||
        s.metaball !== prev.metaball ||
        s.space !== prev.space ||
        s.stops !== prev.stops
      ) {
        syncScene();
      }
      if (s.grid.quality !== prev.grid.quality) resize();
      prev = s;
      dirty = true;
    });

    // ---- Interaction
    let mode: Mode = "none";
    let lastCell: Pt = { x: 0, y: 0 };
    let originCell: Pt = { x: 0, y: 0 };
    let linePreview: { from: Pt; to: Pt } | null = null;
    let marquee: { a: Pt; b: Pt; additive: boolean } | null = null;
    let hover: Pt | null = null;

    const local = (e: { clientX: number; clientY: number }) => {
      const r = wrap.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const worldAt = (sx: number, sy: number) => {
      const s = useStudio.getState();
      const { view } = effectiveCam(s);
      return screenToWorld(sx, sy, view, s.grid.size, cw, ch);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      wrap.setPointerCapture(e.pointerId);
      const p = local(e);
      const s = useStudio.getState();
      const cols = s.grid.cols ?? 16;
      const rows = s.grid.rows ?? 16;
      const w = worldAt(p.x, p.y);
      const cell = cellOf(w.x, w.y);
      lastCell = cell;
      originCell = cell;
      linePreview = null;

      switch (s.tool) {
        case "brush":
          if (!inCanvas(cell, cols, rows)) return;
          s.beginGesture();
          s.startBrush(cell.x, cell.y);
          mode = "draw";
          break;
        case "eraser":
          s.beginGesture();
          s.eraseAt([cell]);
          mode = "erase";
          break;
        case "fill":
          if (!inCanvas(cell, cols, rows)) return;
          s.beginGesture();
          s.fillAt(cell.x, cell.y);
          s.endGesture();
          break;
        case "select": {
          const before = useStudio.getState().selection;
          s.selectAt(cell.x, cell.y, e.shiftKey);
          const after = useStudio.getState().selection;
          if (before === after || (after.length === 0 && !e.shiftKey)) {
            marquee = { a: cell, b: cell, additive: e.shiftKey };
            mode = "marquee";
          }
          break;
        }
        case "move":
        case "duplicate":
          s.beginGesture();
          if (s.startMove(cell.x, cell.y, s.tool === "duplicate")) mode = "move";
          else s.endGesture();
          break;
      }
      dirty = true;
    };

    const onMove = (e: PointerEvent) => {
      const p = local(e);
      const s = useStudio.getState();
      const cols = s.grid.cols ?? 16;
      const rows = s.grid.rows ?? 16;
      const w = worldAt(p.x, p.y);
      const rawCell = cellOf(w.x, w.y);
      hover = inCanvas(rawCell, cols, rows) ? rawCell : null;

      if (mode === "draw") {
        if (e.shiftKey) {
          const clamped = clampCell(rawCell, cols, rows);
          const target = snapRay(lastCell, clamped, s.dirs, cols, rows);
          linePreview = { from: lastCell, to: target };
          dirty = true;
          return;
        }
        linePreview = null;
        if (s.dirs === 8) {
          // Mode 8 directions : zone morte + secteurs diagonaux élargis pour des diagonales nettes.
          let cur = lastCell;
          for (let guard = 0; guard < 64; guard++) {
            const step = pickDiagonalStep(cur, w.x, w.y);
            if (!step) break;
            const next = clampCell(step, cols, rows);
            if (next.x === cur.x && next.y === cur.y) break;
            s.extendBrush(next.x, next.y);
            cur = next;
          }
          lastCell = cur;
        } else {
          const targetCell = clampCell(rawCell, cols, rows);
          if (targetCell.x !== lastCell.x || targetCell.y !== lastCell.y) {
            s.extendBrush(targetCell.x, targetCell.y);
            lastCell = targetCell;
          }
        }
        dirty = true;
        return;
      }

      if (rawCell.x !== lastCell.x || rawCell.y !== lastCell.y) {
        if (mode === "erase") s.eraseAt([...snapSteps(lastCell, rawCell, 8)]);
        else if (mode === "move") s.moveGesture(rawCell.x - originCell.x, rawCell.y - originCell.y);
        else if (mode === "marquee" && marquee) marquee = { ...marquee, b: rawCell };
        lastCell = rawCell;
      }
      dirty = true;
    };

    const onUp = () => {
      if (mode === "draw" && linePreview) {
        useStudio.getState().extendBrush(linePreview.to.x, linePreview.to.y);
        lastCell = linePreview.to;
      }
      if (mode === "marquee" && marquee) {
        useStudio.getState().selectRect(marquee.a.x, marquee.a.y, marquee.b.x, marquee.b.y, marquee.additive);
      }
      if (mode === "draw" || mode === "erase" || mode === "move") useStudio.getState().endGesture();
      mode = "none";
      linePreview = null;
      marquee = null;
      dirty = true;
    };

    const onLeave = () => {
      hover = null;
      dirty = true;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useStudio.getState();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      s.setView({ ...s.view, zoom: s.view.zoom * factor });
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerup", onUp);
    wrap.addEventListener("pointercancel", onUp);
    wrap.addEventListener("pointerleave", onLeave);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    const noMenu = (e: Event) => e.preventDefault();
    wrap.addEventListener("contextmenu", noMenu);

    // ---- Overlay 2D : sélection, curseur de cellule, aperçu ligne droite (Shift), rectangle de sélection
    const drawOverlay = (s: ReturnType<typeof useStudio.getState>) => {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, cw, ch);
      const { cols, rows, view } = effectiveCam(s);
      const k = s.grid.size * view.zoom;
      const toX = (wx: number) => (wx - view.cx) * k + cw / 2;
      const toY = (wy: number) => (wy - view.cy) * k + ch / 2;

      octx.save();
      octx.beginPath();
      octx.rect(toX(0), toY(0), cols * k, rows * k);
      octx.clip();

      octx.lineWidth = 1.5;
      octx.strokeStyle = "#2F6BFF";
      octx.fillStyle = "rgba(47,107,255,0.06)";
      for (const st of s.strokes) {
        if (!s.selection.includes(st.id) || !st.visible) continue;
        const stMode = st.renderMode ?? s.renderMode;
        const stThick = stMode === "metaball" ? (st.metaball ?? s.metaball).thickness : (st.solid ?? s.solid).thickness;
        const stRound = stMode === "metaball" ? 1 : (st.solid ?? s.solid).roundness / 100;
        const hw = stThick * 0.5;
        const pts = st.points;
        if (pts.length === 1) {
          const x = toX(pts[0].x + 0.5);
          const y = toY(pts[0].y + 0.5);
          octx.beginPath();
          octx.roundRect?.(x - hw * k, y - hw * k, hw * 2 * k, hw * 2 * k, hw * k * stRound);
          octx.stroke();
          continue;
        }
        for (const [a, b] of computeRuns(pts)) {
          const ax = toX(pts[a].x + 0.5);
          const ay = toY(pts[a].y + 0.5);
          const bx = toX(pts[b].x + 0.5);
          const by = toY(pts[b].y + 0.5);
          const len = Math.hypot(bx - ax, by - ay);
          octx.save();
          octx.translate(ax, ay);
          octx.rotate(Math.atan2(by - ay, bx - ax));
          octx.beginPath();
          if (octx.roundRect) octx.roundRect(-hw * k, -hw * k, len + 2 * hw * k, 2 * hw * k, hw * k * stRound);
          else octx.rect(-hw * k, -hw * k, len + 2 * hw * k, 2 * hw * k);
          octx.stroke();
          octx.restore();
        }
      }
      octx.restore();

      if (linePreview) {
        const ax = toX(linePreview.from.x + 0.5);
        const ay = toY(linePreview.from.y + 0.5);
        const bx = toX(linePreview.to.x + 0.5);
        const by = toY(linePreview.to.y + 0.5);
        octx.save();
        octx.strokeStyle = "#2F6BFF";
        octx.lineWidth = 2.5;
        octx.setLineDash([6, 4]);
        octx.beginPath();
        octx.moveTo(ax, ay);
        octx.lineTo(bx, by);
        octx.stroke();
        octx.setLineDash([]);
        octx.fillStyle = "#2F6BFF";
        octx.beginPath();
        octx.arc(bx, by, 4, 0, Math.PI * 2);
        octx.fill();
        octx.restore();
      }

      if (hover && (s.tool === "brush" || s.tool === "eraser" || s.tool === "fill")) {
        octx.strokeStyle = s.tool === "eraser" ? "#e5484d" : "rgba(22,22,26,0.55)";
        octx.lineWidth = 1.5;
        octx.setLineDash([4, 3]);
        octx.strokeRect(toX(hover.x) + 0.75, toY(hover.y) + 0.75, k - 1.5, k - 1.5);
        octx.setLineDash([]);
      }
      if (marquee) {
        const x0 = toX(Math.min(marquee.a.x, marquee.b.x));
        const y0 = toY(Math.min(marquee.a.y, marquee.b.y));
        const x1 = toX(Math.max(marquee.a.x, marquee.b.x) + 1);
        const y1 = toY(Math.max(marquee.a.y, marquee.b.y) + 1);
        octx.fillStyle = "rgba(47,107,255,0.10)";
        octx.strokeStyle = "#2F6BFF";
        octx.lineWidth = 1;
        octx.fillRect(x0, y0, x1 - x0, y1 - y0);
        octx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
      }
    };

    // ---- Boucle de rendu : toujours active si une animation tourne, sinon seulement si "dirty".
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const s = useStudio.getState();
      const animating = s.animation.type !== "none" && s.animation.speed > 0;
      if (!dirty && !animating) return;
      dirty = false;
      const { cols, rows, view } = effectiveCam(s);
      const scale = (glCanvas.width / cw) || 1;
      renderer.render({
        width: glCanvas.width,
        height: glCanvas.height,
        cx: view.cx,
        cy: view.cy,
        ppu: s.grid.size * view.zoom * scale,
        canvasSize: [cols, rows],
        background: s.grid.background,
        workspaceBg: "#e3e3e6",
        gridColor: s.grid.color,
        showGrid: s.grid.show,
        showBorder: s.grid.border !== false,
        animation: s.animation,
        time: (performance.now() - t0) / 1000,
      });
      drawOverlay(s);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      unsub();
      ro.disconnect();
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerup", onUp);
      wrap.removeEventListener("pointercancel", onUp);
      wrap.removeEventListener("pointerleave", onLeave);
      wrap.removeEventListener("wheel", onWheel);
      wrap.removeEventListener("contextmenu", noMenu);
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 touch-none select-none"
      style={{ cursor: CURSORS[tool] }}
    >
      <canvas ref={glRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-canvas p-8 text-center text-[15px]">
          <div>
            <p className="font-bold">Le rendu WebGL2 est indisponible.</p>
            <p className="mt-1 opacity-70">{error}. Essayez un navigateur récent avec l'accélération matérielle activée.</p>
          </div>
        </div>
      )}
    </div>
  );
}
