"use client";

import { useEffect, useRef, useState } from "react";
import { cellOf, screenToWorld, snapSteps, zoomAt, type Pt } from "@/core/grid";
import { computeRuns } from "@/core/path";
import { GradientRenderer } from "@/core/render/renderer";
import { buildScene } from "@/core/render/scene";
import { useStudio, type Tool } from "@/store/useStudio";
import { input } from "../input";

type Mode = "none" | "draw" | "erase" | "move" | "pan" | "marquee";

const CURSORS: Record<Tool, string> = {
  brush: "crosshair",
  eraser: "crosshair",
  fill: "cell",
  select: "default",
  move: "grab",
  duplicate: "copy",
};

export function CanvasStage() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const tool = useStudio((s) => s.tool);
  const [panning, setPanning] = useState(false);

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
        buildScene(s.strokes, { mode: s.renderMode, solid: s.solid, metaball: s.metaball, space: s.space })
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
        s.space !== prev.space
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
    let panLast = { x: 0, y: 0 };
    let marquee: { a: Pt; b: Pt; additive: boolean } | null = null;
    let hover: Pt | null = null;

    const local = (e: { clientX: number; clientY: number }) => {
      const r = wrap.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const cellAt = (sx: number, sy: number): Pt => {
      const s = useStudio.getState();
      const w = screenToWorld(sx, sy, s.view, s.grid.size, cw, ch);
      return cellOf(w.x, w.y);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button === 2) return;
      wrap.setPointerCapture(e.pointerId);
      const p = local(e);
      const s = useStudio.getState();
      const cell = cellAt(p.x, p.y);
      lastCell = cell;
      originCell = cell;
      if (e.button === 1 || input.space) {
        mode = "pan";
        panLast = p;
        setPanning(true);
        return;
      }
      switch (s.tool) {
        case "brush":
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
      const cell = cellAt(p.x, p.y);
      hover = cell;
      if (mode === "pan") {
        const k = s.grid.size * s.view.zoom;
        s.setView({ ...s.view, cx: s.view.cx - (p.x - panLast.x) / k, cy: s.view.cy - (p.y - panLast.y) / k });
        panLast = p;
      } else if (cell.x !== lastCell.x || cell.y !== lastCell.y) {
        if (mode === "draw") s.extendBrush(cell.x, cell.y);
        else if (mode === "erase") s.eraseAt([...snapSteps(lastCell, cell, 8)]);
        else if (mode === "move") s.moveGesture(cell.x - originCell.x, cell.y - originCell.y);
        else if (mode === "marquee" && marquee) marquee = { ...marquee, b: cell };
        lastCell = cell;
      }
      dirty = true;
    };

    const onUp = () => {
      if (mode === "marquee" && marquee) {
        useStudio.getState().selectRect(marquee.a.x, marquee.a.y, marquee.b.x, marquee.b.y, marquee.additive);
      }
      if (mode === "draw" || mode === "erase" || mode === "move") useStudio.getState().endGesture();
      mode = "none";
      marquee = null;
      setPanning(false);
      dirty = true;
    };

    const onLeave = () => {
      hover = null;
      dirty = true;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      const s = useStudio.getState();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      s.setView(zoomAt(s.view, factor, p.x, p.y, s.grid.size, cw, ch));
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerup", onUp);
    wrap.addEventListener("pointercancel", onUp);
    wrap.addEventListener("pointerleave", onLeave);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    const noMenu = (e: Event) => e.preventDefault();
    wrap.addEventListener("contextmenu", noMenu);

    // ---- Overlay 2D : sélection, curseur de cellule, rectangle de sélection
    const drawOverlay = (s: ReturnType<typeof useStudio.getState>) => {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, cw, ch);
      const k = s.grid.size * s.view.zoom;
      const toX = (wx: number) => (wx - s.view.cx) * k + cw / 2;
      const toY = (wy: number) => (wy - s.view.cy) * k + ch / 2;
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

      if (hover && (s.tool === "brush" || s.tool === "eraser" || s.tool === "fill") && mode !== "pan") {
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
      const scale = (glCanvas.width / cw) || 1;
      renderer.render({
        width: glCanvas.width,
        height: glCanvas.height,
        cx: s.view.cx,
        cy: s.view.cy,
        ppu: s.grid.size * s.view.zoom * scale,
        background: s.grid.background,
        gridColor: s.grid.color,
        showGrid: s.grid.show,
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
      style={{ cursor: panning ? "grabbing" : CURSORS[tool] }}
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
