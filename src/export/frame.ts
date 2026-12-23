/** Rendu hors-écran d'un projet (PNG, GIF, MP4) avec le même moteur WebGL que l'éditeur. */
import { bboxOf } from "../core/graph";
import type { ProjectFile } from "../core/project";
import { GradientRenderer } from "../core/render/renderer";
import { buildScene } from "../core/render/scene";

export interface Exporter {
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  /** Rend la frame au temps `time` (secondes) ; le canvas retourné est valide immédiatement. */
  render: (time: number) => HTMLCanvasElement;
  dispose: () => void;
}

/** Dimensions d'export : cadrage sur le canvas imposé (ou sur le dessin pour les projets hérités). */
export function exportSize(project: ProjectFile, cellPx: number, maxSide: number) {
  const { cols, rows } = project.settings.grid;
  const bounded = typeof cols === "number" && cols > 0 && typeof rows === "number" && rows > 0;
  const bb = bboxOf(project.strokes) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const bw = bounded ? cols : bb.maxX - bb.minX + 2;
  const bh = bounded ? rows : bb.maxY - bb.minY + 2;
  const k = Math.min(1, maxSide / (Math.max(bw, bh) * cellPx));
  const ppu = cellPx * k;
  // Dimensions paires (requis par H.264).
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return { width: even(bw * ppu), height: even(bh * ppu), ppu, bb, bw, bh, bounded };
}

export function createExporter(project: ProjectFile, cellPx = 64, maxSide = 4096): Exporter {
  const { width, height, ppu, bb, bw, bh, bounded } = exportSize(project, cellPx, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const renderer = new GradientRenderer(canvas);
  const st = project.settings;
  const solid = st.solid ?? { roundness: st.roundness, thickness: st.thickness, gradientBy: st.gradientBy };
  renderer.setScene(
    buildScene(project.strokes, {
      mode: st.renderMode,
      solid,
      metaball: st.metaball,
      space: st.space,
      stops: st.stops,
    })
  );
  const cx = bounded ? bw / 2 : (bb.minX + bb.maxX) / 2;
  const cy = bounded ? bh / 2 : (bb.minY + bb.maxY) / 2;
  return {
    width,
    height,
    canvas,
    render: (time: number) => {
      renderer.render({
        width,
        height,
        cx,
        cy,
        ppu,
        canvasSize: bounded ? [bw, bh] : undefined,
        background: st.grid.background,
        gridColor: st.grid.color,
        showGrid: false,
        showBorder: false,
        animation: st.animation,
        time,
      });
      return canvas;
    },
    dispose: () => renderer.dispose(),
  };
}

/** Durée (s) d'une boucle sans couture pour l'animation courante. */
export function loopDuration(project: ProjectFile): number {
  const a = project.settings.animation;
  if (a.type === "none") return 2;
  const sp = Math.max(a.speed, 0.01);
  let p = 4;
  if (a.type === "flow") p = (a.loop ? 2 : 1) / sp;
  else if (a.type === "pulse") p = 1 / sp;
  else if (a.type === "breathing") p = 2 / sp;
  return Math.min(8, Math.max(1, p));
}
