import { GIFEncoder, applyPalette, quantize } from "gifenc";
import type { ProjectFile } from "../core/project";
import { downloadBlob, stamp } from "./download";
import { createExporter, loopDuration } from "./frame";

/** GIF animé : boucle de l'animation courante (une palette optimisée par frame). */
export async function exportGIF(project: ProjectFile, onProgress?: (p: number) => void) {
  const fps = 20;
  const duration = loopDuration(project);
  const frames = Math.round(duration * fps);
  const ex = createExporter(project, 40, 560);
  const tmp = document.createElement("canvas");
  tmp.width = ex.width;
  tmp.height = ex.height;
  const ctx = tmp.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  const gif = GIFEncoder();
  try {
    for (let i = 0; i < frames; i++) {
      const src = ex.render((i / frames) * duration);
      ctx.drawImage(src, 0, 0);
      const { data } = ctx.getImageData(0, 0, ex.width, ex.height);
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), ex.width, ex.height, { palette, delay: 1000 / fps });
      onProgress?.((i + 1) / frames);
      await new Promise((r) => setTimeout(r, 0));
    }
    gif.finish();
    downloadBlob(new Blob([gif.bytes() as BlobPart], { type: "image/gif" }), `gradient-grid-${stamp()}.gif`);
  } finally {
    ex.dispose();
  }
}
