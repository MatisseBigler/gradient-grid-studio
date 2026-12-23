/* Tests du moteur (sans navigateur) : `npm test` */
import assert from "node:assert/strict";
import { DEFAULT_ANIMATION } from "../src/core/animation";
import { sampleGradient, stopsToCss } from "../src/core/gradient";
import { buildGraph, components, eraseCells, findEndpointStroke, hitTest, intersections, type Stroke } from "../src/core/graph";
import { cellKey, clampCell, computeFitZoom, inCanvas, snapSteps, zoomAt } from "../src/core/grid";
import { DEFAULT_METABALL, fieldKernel } from "../src/core/metaball";
import { buildPoints, buildSegments, computeRuns, pathLength } from "../src/core/path";
import type { ProjectFile } from "../src/core/project";
import { buildScene, FLOATS_PER_INSTANCE } from "../src/core/render/scene";
import { sdSegment } from "../src/core/sdf";
import { buildSVG } from "../src/export/svg";
import { parseProject, serializeProject } from "../src/export/project";

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log("  ok  ", name);
};
const pts = (a: Array<[number, number]>) => a.map(([x, y]) => ({ x, y }));
const stroke = (id: number, a: Array<[number, number]>): Stroke => ({
  id,
  name: `Tracé ${id}`,
  points: pts(a),
  colors: ["#ff0000", "#880000", "#000000"],
  visible: true,
  locked: false,
});

test("snapSteps 8 directions : diagonale puis ligne droite", () => {
  const s = snapSteps({ x: 0, y: 0 }, { x: 3, y: 1 }, 8);
  assert.deepEqual(s, [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }]);
});

test("snapSteps 4 directions : jamais de diagonale", () => {
  const s = snapSteps({ x: 0, y: 0 }, { x: 2, y: 2 }, 4);
  for (let i = 1; i < s.length; i++) {
    assert.equal(Math.abs(s[i].x - s[i - 1].x) + Math.abs(s[i].y - s[i - 1].y), 1);
  }
  assert.deepEqual(s[s.length - 1], { x: 2, y: 2 });
});

test("zoomAt garde le point sous le curseur fixe", () => {
  const v = zoomAt({ cx: 3, cy: 2, zoom: 1 }, 2, 100, 80, 48, 800, 600);
  const wx = 3 + (100 - 400) / 48;
  const after = v.cx + (100 - 400) / (48 * v.zoom);
  assert.ok(Math.abs(wx - after) < 1e-9);
});

test("computeRuns fusionne les pas alignés", () => {
  const p = pts([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [3, 3]]);
  assert.deepEqual(computeRuns(p), [[0, 2], [2, 4], [4, 5]]);
});

test("dégradé le long du chemin : continu de 0 à 1, sans repartir à zéro", () => {
  const p = pts([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [3, 3]]);
  const segs = buildSegments(p, "path");
  assert.equal(segs[0].t0, 0);
  assert.equal(segs[segs.length - 1].t1, 1);
  for (let i = 1; i < segs.length; i++) assert.ok(Math.abs(segs[i].t0 - segs[i - 1].t1) < 1e-12, "t continu aux jonctions");
  assert.ok(Math.abs(pathLength(p) - (2 + 2 + Math.SQRT2)) < 1e-9);
});

test("mode Segment : chaque segment repart de 0 → 1", () => {
  const segs = buildSegments(pts([[0, 0], [1, 0], [1, 1]]), "segment");
  assert.deepEqual(segs.map((s) => [s.t0, s.t1]), [[0, 1], [0, 1]]);
});

test("mode Cellule : chaque cellule a son dégradé complet (motif répété)", () => {
  const segs = buildSegments(pts([[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]]), "cell");
  assert.deepEqual(segs.map((s) => s.cells), [3, 1]);
});

test("metaball : une bille par cellule, t continu le long du chemin", () => {
  const p = pts([[0, 0], [1, 0], [2, 0], [3, 0]]);
  const balls = buildPoints(p, "path");
  assert.equal(balls.length, 4);
  assert.equal(balls[0].t0, 0);
  assert.equal(balls[3].t0, 1);
  assert.ok(balls.every((b) => b.cells === 0));
  assert.ok(buildPoints(p, "cell").every((b) => b.cells <= -1));
});

test("palette : extrémités et milieu", () => {
  assert.deepEqual(sampleGradient(["#ff0000", "#00ff00", "#0000ff"], 0), [255, 0, 0]);
  assert.deepEqual(sampleGradient(["#ff0000", "#00ff00", "#0000ff"], 0.5), [0, 255, 0]);
  assert.deepEqual(sampleGradient(["#ff0000", "#00ff00", "#0000ff"], 1), [0, 0, 255]);
});

test("graphe : intersection et composantes connexes", () => {
  const a = stroke(1, [[0, 1], [1, 1], [2, 1]]);
  const b = stroke(2, [[1, 0], [1, 1], [1, 2]]);
  const far = stroke(3, [[10, 10]]);
  const g = buildGraph([a, b, far]);
  assert.equal(g.nodes.size, 6);
  assert.equal(intersections(g).length, 1);
  assert.equal(components(g).length, 2);
});

test("graphe : cellules voisines de tracés différents sont connectées", () => {
  const g = buildGraph([stroke(1, [[0, 0]]), stroke(2, [[1, 0]])]);
  assert.equal(components(g).length, 1);
});

test("gomme : un tracé coupé est scindé en deux", () => {
  let id = 10;
  const s = stroke(1, [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]);
  const res = eraseCells([s], new Set([cellKey(2, 0)]), () => id++);
  assert.equal(res.changed, true);
  assert.equal(res.strokes.length, 2);
  assert.equal(res.strokes[0].points.length, 2);
  assert.equal(res.strokes[1].points.length, 2);
});

test("hitTest et extrémités", () => {
  const s = stroke(1, [[0, 0], [1, 0], [2, 0]]);
  assert.equal(hitTest([s], 1, 0)?.id, 1);
  assert.equal(hitTest([s], 5, 5), null);
  assert.deepEqual(findEndpointStroke([s], 2, 0)?.atStart, false);
  assert.deepEqual(findEndpointStroke([s], 0, 0)?.atStart, true);
  assert.equal(findEndpointStroke([s], 1, 0), null);
});

test("SDF : roundness 0 = coin carré, 100 = coin rond", () => {
  const seg = { ax: 0, ay: 0, bx: 0, by: 0, t0: 0, t1: 0, cells: 0 };
  const w = 0.5;
  // Point dans le coin de la boîte carrée (0.45, 0.45)
  assert.ok(sdSegment(seg, 0.45, 0.45, w, 0) < 0, "carré : dedans");
  assert.ok(sdSegment(seg, 0.45, 0.45, w, 1) > 0, "rond : dehors");
  assert.ok(Math.abs(sdSegment(seg, 0.5, 0, w, 1)) < 1e-9, "bord à w");
});

test("metaball : noyau 0.5 au bord, deux formes proches fusionnent", () => {
  assert.equal(fieldKernel(0, 0.5), 0.5);
  const infl = DEFAULT_METABALL.influence;
  const gap = infl * 0.8; // vide entre les formes
  const mid = fieldKernel(gap / 2, infl) * 2;
  assert.ok(mid > DEFAULT_METABALL.threshold, "fusion sous le rayon d'influence");
  assert.ok(fieldKernel(infl * 1.4, infl) * 2 < DEFAULT_METABALL.threshold, "pas de fusion au-delà");
});

const project: ProjectFile = {
  app: "gradient-grid-studio",
  version: 1,
  strokes: [stroke(1, [[0, 0], [1, 0], [2, 0], [2, 1]]), stroke(2, [[4, 0]])],
  nextId: 3,
  settings: {
    dirs: 8,
    roundness: 100,
    thickness: 1,
    renderMode: "solid",
    gradientBy: "path",
    space: "local",
    intersection: "continue",
    metaball: DEFAULT_METABALL,
    colors: ["#ff0000", "#880000", "#000000"],
    animation: DEFAULT_ANIMATION,
    grid: { size: 48, show: true, color: "#d9d9d9", background: "#F4F4F4", quality: 1 },
  },
  view: { cx: 0, cy: 0, zoom: 1 },
};

test("SVG : chemins, couleurs et dégradés conservés", () => {
  const svg = buildSVG(project);
  assert.ok(svg.startsWith("<?xml"));
  assert.equal((svg.match(/<rect /g) ?? []).length, 4, "fond + 3 segments");
  const meta = buildSVG({ ...project, settings: { ...project.settings, renderMode: "metaball" } });
  assert.equal((meta.match(/<circle /g) ?? []).length, 5, "une bille par cellule");
});

test("SVG : un dégradé par segment, tous alignés sur le même tracé", () => {
  const svg = buildSVG(project);
  assert.equal((svg.match(/<linearGradient /g) ?? []).length, 2);
  assert.ok(svg.includes('stop-color="#ff0000"'));
  assert.ok(svg.includes('id="trace-1"'));
  assert.ok(!svg.includes('filter="url(#goo)"'));
  const meta = buildSVG({ ...project, settings: { ...project.settings, renderMode: "metaball" } });
  assert.ok(meta.includes('filter="url(#goo)"'));
});

test("projet JSON : aller-retour", () => {
  const back = parseProject(serializeProject(project));
  assert.deepEqual(back, project);
  assert.throws(() => parseProject('{"app":"autre"}'));
});

test("canvas borné : clampCell, inCanvas, computeFitZoom et clip SVG", () => {
  assert.equal(inCanvas({ x: 0, y: 0 }, 16, 16), true);
  assert.equal(inCanvas({ x: 16, y: 0 }, 16, 16), false);
  assert.deepEqual(clampCell({ x: -3, y: 20 }, 16, 16), { x: 0, y: 15 });
  const fit = computeFitZoom(24, 16, 40, 1000, 800);
  assert.ok(fit > 0.25 && fit <= 4);
  const bounded: ProjectFile = {
    ...project,
    settings: {
      ...project.settings,
      grid: { ...project.settings.grid, cols: 10, rows: 8 },
    },
  };
  const svg = buildSVG(bounded);
  assert.ok(svg.includes('clip-path="url(#canvas-clip)"'));
  assert.ok(svg.includes('width="640" height="512"'));
});

test("stops de dégradé personnalisés et joints en onglet", () => {
  assert.deepEqual(sampleGradient(["#ff0000", "#00ff00", "#0000ff"], 0.25, [0, 0.25, 1]), [0, 255, 0]);
  assert.ok(stopsToCss(["#ff0000", "#00ff00", "#0000ff"], 90, [0, 0.2, 1]).includes("20.0%"));
  // Réordonnement automatique si un stop dépasse un autre
  assert.deepEqual(sampleGradient(["#ff0000", "#00ff00", "#0000ff"], 0.25, [0, 1, 0.25]), [0, 0, 255]);

  const sc = buildScene([stroke(1, [[0, 0], [1, 0], [2, 0], [3, 1]])], {
    mode: "solid",
    solid: { roundness: 0, thickness: 1, gradientBy: "path" },
    metaball: DEFAULT_METABALL,
    space: "local",
    stops: [0.1, 0.4, 0.9],
  });
  assert.equal(sc.solidCount, 2);
  // Stop positions stored in palette alpha byte
  assert.equal(sc.palette[3], Math.round(0.1 * 255));
  assert.equal(sc.palette[7], Math.round(0.4 * 255));
  assert.equal(sc.palette[11], Math.round(0.9 * 255));
  // Segment 0: free start (0,0), joined end (!= 0)
  assert.equal(sc.instances[13], 0);
  assert.equal(sc.instances[14], 0);
  assert.ok(Math.hypot(sc.instances[15], sc.instances[16]) > 0.99);
  // Segment 1: opposite inward normal at start, free end (0,0)
  const o1 = FLOATS_PER_INSTANCE;
  assert.ok(Math.abs(sc.instances[o1 + 13] + sc.instances[15]) < 1e-6);
  assert.ok(Math.abs(sc.instances[o1 + 14] + sc.instances[16]) < 1e-6);
  assert.equal(sc.instances[o1 + 15], 0);
  assert.equal(sc.instances[o1 + 16], 0);
});

test("ordre Z entrelacé : lots consécutifs solide / metaball / solide", () => {
  const s1: Stroke = { ...stroke(1, [[0, 0], [1, 0]]), renderMode: "solid" };
  const s2: Stroke = { ...stroke(2, [[0, 0], [1, 0]]), renderMode: "metaball" };
  const s3: Stroke = { ...stroke(3, [[0, 0], [1, 0]]), renderMode: "solid" };
  const sc = buildScene([s1, s2, s3], {
    mode: "solid",
    solid: { roundness: 100, thickness: 1, gradientBy: "path" },
    metaball: DEFAULT_METABALL,
    space: "local",
  });
  assert.deepEqual(sc.batches, [
    { mode: "solid", offset: 0, count: 1 },
    { mode: "metaball", offset: 1, count: 1 },
    { mode: "solid", offset: 2, count: 1 },
  ]);
});

console.log(`\n${passed} tests OK`);
