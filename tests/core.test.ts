/* Tests du moteur (sans navigateur) : `npm test` */
import assert from "node:assert/strict";
import { DEFAULT_ANIMATION } from "../src/core/animation";
import { sampleGradient } from "../src/core/gradient";
import { buildGraph, components, eraseCells, findEndpointStroke, hitTest, intersections, type Stroke } from "../src/core/graph";
import { cellKey, snapSteps, zoomAt } from "../src/core/grid";
import { MAX_RADIUS, baseRadius, beadRadius, buildBeads } from "../src/core/metaball";
import { buildPoints, buildSegments, computeRuns, pathLength } from "../src/core/path";
import type { ProjectFile } from "../src/core/project";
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
  name: `Stroke ${id}`,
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

test("metaball : le rayon croît avec l'épaisseur et le nombre de passages (plafonné)", () => {
  assert.ok(baseRadius(0.04) < baseRadius(0.5) && baseRadius(0.5) < baseRadius(1));
  assert.ok(baseRadius(1) > 0.5, "billes qui se chevauchent à l'épaisseur max");
  assert.ok(beadRadius(0.1, 4) > beadRadius(0.1, 1));
  assert.equal(beadRadius(0.5, 100), MAX_RADIUS);
});

test("metaball : un trait qui repasse sur une cellule l'épaissit (anneaux concentriques)", () => {
  const a = stroke(1, [[0, 0], [1, 0], [2, 0]]);
  const b = stroke(2, [[1, -1], [1, 0], [1, 1]]);
  const beads = buildBeads([a, b], "path", 0.5);
  const atCell = beads.filter((x) => x.seg.key === cellKey(1, 0));
  assert.equal(atCell.length, 2);
  assert.ok(atCell[0].radius > atCell[1].radius, "le premier passage est le plus grand, le dernier est au centre");
  const alone = beads.find((x) => x.seg.key === cellKey(0, 0));
  assert.ok(alone && alone.radius < atCell[0].radius);
});

test("metaball : une bille intermédiaire sur chaque pas diagonal", () => {
  assert.equal(buildPoints(pts([[0, 0], [1, 1], [2, 1]]), "path").length, 4);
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
    colors: ["#ff0000", "#880000", "#000000"],
    animation: DEFAULT_ANIMATION,
    metaball: { strength: 0.3, radius: 0.6, threshold: 0.5 },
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
  assert.ok(!svg.includes("<circle"));
});

test("projet JSON : aller-retour", () => {
  const back = parseProject(serializeProject(project));
  assert.deepEqual(back, project);
  assert.throws(() => parseProject('{"app":"autre"}'));
});

console.log(`\n${passed} tests OK`);
