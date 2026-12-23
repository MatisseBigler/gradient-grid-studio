/**
 * Export SVG vectoriel : chemins (boîtes arrondies orientées), couleurs et dégradés conservés.
 *  - Chaque segment = <rect rx> + <linearGradient> aligné sur le segment (dégradé le long du tracé).
 *  - Espace « Monde » / « Radial » : dégradé unique en coordonnées utilisateur.
 *  - Metaball : filtre « goo » (flou + seuil alpha) qui approxime le rendu GPU.
 * L'image exportée est la frame à t = 0 (l'animation reste dans l'app / GIF / MP4).
 */
import { gooParams } from "../core/metaball";
import { bboxOf } from "../core/graph";
import { hexToRgb, orderedStops, sampleGradient, type Gradient3, type GradientStops } from "../core/gradient";
import { buildPoints, buildSegments } from "../core/path";
import type { ProjectFile } from "../core/project";

const f = (n: number) => (Math.round(n * 100) / 100).toString();
const hex = (c: [number, number, number]) =>
  "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function stopsBetween(colors: Gradient3, t0: number, t1: number, stops?: GradientStops): string {
  const lo = Math.min(t0, t1);
  const hi = Math.max(t0, t1);
  const stopPos = orderedStops(colors, stops).map((s) => s.pos);
  const keys = [lo, ...stopPos.filter((k) => k > lo + 1e-6 && k < hi - 1e-6), hi];
  return keys
    .map((k) => {
      const off = hi - lo < 1e-9 ? 0 : (k - lo) / (hi - lo);
      // Si t0 > t1 le dégradé est inversé : on retourne l'offset.
      const o = t0 <= t1 ? off : 1 - off;
      return { o, c: hex(sampleGradient(colors, k, stops)) };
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
  const cols = st.grid.cols;
  const rows = st.grid.rows;
  const bounded = typeof cols === "number" && cols > 0 && typeof rows === "number" && rows > 0;
  const visible = project.strokes.filter((s) => s.visible && s.points.length > 0);
  const bb = bboxOf(visible) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const W = bounded ? cols * cell : (bb.maxX - bb.minX + margin * 2) * cell;
  const H = bounded ? rows * cell : (bb.maxY - bb.minY + margin * 2) * cell;
  const X = (wx: number) => (bounded ? wx : wx - bb.minX + margin) * cell;
  const Y = (wy: number) => (bounded ? wy : wy - bb.minY + margin) * cell;

  const defs: string[] = [];
  if (bounded) {
    defs.push(`<clipPath id="canvas-clip"><rect x="0" y="0" width="${f(W)}" height="${f(H)}"/></clipPath>`);
  }
  const layerGroups: Array<{ meta: boolean; items: string[] }> = [];
  let hasMeta = false;

  visible.forEach((stroke) => {
    const mode = stroke.renderMode ?? st.renderMode;
    const meta = mode === "metaball";
    const solidCfg = stroke.solid ?? st.solid;
    const metaCfg = stroke.metaball;
    const gradBy = meta ? "path" : (solidCfg?.gradientBy ?? st.gradientBy);
    const thick = meta ? (metaCfg?.thickness ?? st.thickness) : (solidCfg?.thickness ?? st.thickness);
    const w = thick * 0.5;
    const rx = w * ((solidCfg?.roundness ?? st.roundness) / 100) * cell;
    const space = stroke.space ?? st.space;
    const strokeStops = stroke.stops ?? st.stops;
    const world = space === "world";
    const radial = space === "radial";

    const segs = meta ? buildPoints(stroke.points, gradBy) : buildSegments(stroke.points, gradBy);
    const gid = `g${stroke.id}`;
    if (world || radial) {
      defs.push(
        radial
          ? `<radialGradient id="${gid}" gradientUnits="userSpaceOnUse" cx="${f(X((bb.minX + bb.maxX) / 2))}" cy="${f(Y((bb.minY + bb.maxY) / 2))}" r="${f(0.5 * Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) * cell)}">${stopsBetween(stroke.colors, 0, 1, strokeStops)}</radialGradient>`
          : `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f(X(bb.minX))}" y1="0" x2="${f(X(bb.maxX))}" y2="0">${stopsBetween(stroke.colors, 0, 1, strokeStops)}</linearGradient>`
      );
    }
    const parts: string[] = [];
    segs.forEach((s, i) => {
      if (meta) {
        const t = s.cells < 0 ? 0.5 : s.t0;
        const col = world || radial ? `url(#${gid})` : hex(sampleGradient(stroke.colors, t, strokeStops));
        parts.push(`<circle cx="${f(X((s.ax + s.bx) / 2))}" cy="${f(Y((s.ay + s.by) / 2))}" r="${f(w * cell)}" fill="${col}"/>`);
        return;
      }
      const dx = (s.bx - s.ax) * cell;
      const dy = (s.by - s.ay) * cell;
      const len = Math.hypot(dx, dy);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      let fill: string;
      if (world || radial) fill = `url(#${gid})`;
      else if (s.cells > 0 && len > 1e-6) {
        const step = len / s.cells;
        const id = `${gid}_${i}`;
        defs.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(-step / 2)}" y1="0" x2="${f(step / 2)}" y2="0" spreadMethod="repeat">${stopsBetween(stroke.colors, 0, 1, strokeStops)}</linearGradient>`
        );
        fill = `url(#${id})`;
      } else if (len < 1e-6 || Math.abs(s.t1 - s.t0) < 1e-9) {
        fill = hex(sampleGradient(stroke.colors, s.t0, strokeStops));
      } else {
        const id = `${gid}_${i}`;
        defs.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(len)}" y2="0">${stopsBetween(stroke.colors, s.t0, s.t1, strokeStops)}</linearGradient>`
        );
        fill = `url(#${id})`;
      }
      parts.push(
        `<rect x="${f(-w * cell)}" y="${f(-w * cell)}" width="${f(len + 2 * w * cell)}" height="${f(2 * w * cell)}" rx="${f(rx)}" fill="${fill}" transform="translate(${f(X(s.ax))} ${f(Y(s.ay))}) rotate(${f(ang)})"/>`
      );
    });
    const group = `<g id="trace-${stroke.id}" data-name="${stroke.name.replace(/"/g, "")}">${parts.join("")}</g>`;
    if (meta) hasMeta = true;
    const prevGroup = layerGroups[layerGroups.length - 1];
    if (prevGroup && prevGroup.meta === meta) prevGroup.items.push(group);
    else layerGroups.push({ meta, items: [group] });
  });

  let filter = "";
  if (hasMeta) {
    const g = gooParams(st.metaball, cell);
    filter = `<filter id="goo" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${f(g.std)}" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${g.contrast} ${f(g.offset)}"/></filter>`;
  }
  const [r, g2, b] = hexToRgb(st.grid.background);
  const artwork = layerGroups
    .map((lg) => (lg.meta ? `<g filter="url(#goo)">${lg.items.join("\n")}</g>` : `<g>${lg.items.join("\n")}</g>`))
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}">
<title>Gradient Grid Studio</title>
<defs>${filter}${defs.join("")}</defs>
<rect width="100%" height="100%" fill="${hex([r, g2, b])}"/>
${bounded ? `<g clip-path="url(#canvas-clip)">${artwork}</g>` : artwork}
</svg>
`;
}
