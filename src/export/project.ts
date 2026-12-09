import type { ProjectFile } from "../core/project";

export function serializeProject(project: ProjectFile): string {
  return JSON.stringify(project, null, 2);
}

export function parseProject(text: string): ProjectFile {
  const data = JSON.parse(text) as ProjectFile;
  if (data?.app !== "gradient-grid-studio" || !Array.isArray(data.strokes)) {
    throw new Error("Fichier de projet invalide");
  }
  return data;
}
