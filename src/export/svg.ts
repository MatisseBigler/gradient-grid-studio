/**
 * Export SVG vectoriel : chemins (boîtes arrondies orientées), couleurs et dégradés conservés.
 *  - Chaque segment = <rect rx> + <linearGradient> aligné sur le segment (dégradé le long du tracé).
 *  - Espace « Monde » / « Radial » : dégradé unique en coordonnées utilisateur.
 *  - Metaball : une bille (<circle>) par cellule, rayons et couleurs identiques au rendu GPU.
 * L'image exportée est la frame à t = 0 (l'animation reste dans l'app / GIF / MP4).
 */
import { buildBeads } from "../core/metaball";
import { bboxOf } from "../core/graph";
import { hexToRgb, sampleGradient, type Gradient3 } from "../core/gradient";
import { buildSegments } from "../core/path";
import type { ProjectFile } from "../core/project";

const f = (n: number) => (Math.round(n * 100) / 100).toString();
const hex = (c: [number, number, number]) =>
  "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function stopsBetween(colors: Gradient3, t0: number, t1: number): string {
  const lo = Math.min(t0, t1);
  const hi = Math.max(t0, t1);
  const keys = [lo, ...[0, 0.5, 1].filter((k) => k > lo + 1e-6 && k < hi - 1e-6), hi];
  return keys
    .map((k) => {
      const off = hi - lo < 1e-9 ? 0 : (k - lo) / (hi - lo);
      // Si t0 > t1 le dégradé est inversé : on retourne l'offset.
      const o = t0 <= t1 ? off : 1 - off;
      return { o, c: hex(sampleGradient(colors, k)) };
    })
    .sort((a, b) => a.o - b.o)
    .map((s) => `<stop offset="${f(s.o)}" stop-color="${s.c}"/>`)
    .join("");
}

export interface SvgOptions {
  /** Pixels par cellule dans le SVG. */
  cellPx?: number;
  /** Marge en cellules. */
  margin?: number;
}

export function buildSVG(project: ProjectFile, opts: SvgOptions = {}): string {
  const cell = opts.cellPx ?? 64;
  const margin = opts.margin ?? 1;
  const st = project.settings;
  const visible = project.strokes.filter((s) => s.visible && s.points.length > 0);
  const bb = bboxOf(visible) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const W = (bb.maxX - bb.minX + margin * 2) * cell;
  const H = (bb.maxY - bb.minY + margin * 2) * cell;
  const X = (wx: number) => (wx - bb.minX + margin) * cell;
  const Y = (wy: number) => (wy - bb.minY + margin) * cell;
  const w = st.thickness * 0.5;
  const rx = w * (st.roundness / 100) * cell;

  const defs: string[] = [];
  const shapes: string[] = [];
  const meta = st.renderMode === "metaball";
  const beads = meta ? buildBeads(visible, st.gradientBy, st.thickness) : [];
  const world = st.space === "world";
  const radial = st.space === "radial";

  const gradientDef = (id: number, colors: Gradient3) =>
    radial
      ? `<radialGradient id="g${id}" gradientUnits="userSpaceOnUse" cx="${f(X((bb.minX + bb.maxX) / 2))}" cy="${f(Y((bb.minY + bb.maxY) / 2))}" r="${f(0.5 * Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) * cell)}">${stopsBetween(colors, 0, 1)}</radialGradient>`
      : `<linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${f(X(bb.minX))}" y1="0" x2="${f(X(bb.maxX))}" y2="0">${stopsBetween(colors, 0, 1)}</linearGradient>`;

  visible.forEach((stroke) => {
    if (meta) {
      const circles = beads
        .filter((b) => b.stroke === stroke)
        .map((b) => {
          const t = b.seg.cells < 0 ? 0.5 : b.seg.t0;
          const fill = world || radial ? "" : hex(sampleGradient(stroke.colors, t));
          return `<circle cx="${f(X((b.seg.ax + b.seg.bx) / 2))}" cy="${f(Y((b.seg.ay + b.seg.by) / 2))}" r="${f(b.radius * cell)}" fill="${fill || `url(#g${stroke.id})`}"/>`;
        });
      if (world || radial) defs.push(gradientDef(stroke.id, stroke.colors));
      shapes.push(`<g id="trace-${stroke.id}" data-name="${stroke.name.replace(/"/g, "")}">${circles.join("")}</g>`);
      return;
    }
    const segs = buildSegments(stroke.points, st.gradientBy);
    const gid = `g${stroke.id}`;
    if (world || radial) defs.push(gradientDef(stroke.id, stroke.colors));
    const parts: string[] = [];
    segs.forEach((s, i) => {
      const dx = (s.bx - s.ax) * cell;
      const dy = (s.by - s.ay) * cell;
      const len = Math.hypot(dx, dy);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      let fill: string;
      if (world || radial) fill = `url(#${gid})`;
      else if (s.cells > 0 && len > 1e-6) {
        // Un dégradé par cellule : un motif qui se répète tous les `step` pixels.
        const step = len / s.cells;
        const id = `${gid}_${i}`;
        defs.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(-step / 2)}" y1="0" x2="${f(step / 2)}" y2="0" spreadMethod="repeat">${stopsBetween(stroke.colors, 0, 1)}</linearGradient>`
        );
        fill = `url(#${id})`;
      } else if (len < 1e-6 || Math.abs(s.t1 - s.t0) < 1e-9) {
        fill = hex(sampleGradient(stroke.colors, s.t0));
      } else {
        const id = `${gid}_${i}`;
        defs.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(len)}" y2="0">${stopsBetween(stroke.colors, s.t0, s.t1)}</linearGradient>`
        );
        fill = `url(#${id})`;
      }
      parts.push(
        `<rect x="${f(-w * cell)}" y="${f(-w * cell)}" width="${f(len + 2 * w * cell)}" height="${f(2 * w * cell)}" rx="${f(rx)}" fill="${fill}" transform="translate(${f(X(s.ax))} ${f(Y(s.ay))}) rotate(${f(ang)})"/>`
      );
    });
    shapes.push(`<g id="trace-${stroke.id}" data-name="${stroke.name.replace(/"/g, "")}">${parts.join("")}</g>`);
  });

  const [r, g2, b] = hexToRgb(st.grid.background);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}">
<title>Gradient Grid Studio</title>
<defs>${defs.join("")}</defs>
<rect width="100%" height="100%" fill="${hex([r, g2, b])}"/>
<g>${shapes.join("\n")}</g>
</svg>
`;
}
