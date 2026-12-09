import type { ProjectFile } from "../core/project";
import { downloadBlob, stamp } from "./download";
import { createExporter } from "./frame";

export async function exportPNG(project: ProjectFile, time = 0) {
  const ex = createExporter(project, 96, 4096);
  try {
    const canvas = ex.render(time);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) throw new Error("Échec de l'encodage PNG");
    downloadBlob(blob, `gradient-grid-${stamp()}.png`);
  } finally {
    ex.dispose();
  }
}
