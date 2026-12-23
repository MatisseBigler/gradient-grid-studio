/**
 * Graphe du dessin. Chaque cellule active est un nœud ; les arêtes mémorisent
 * (1) le chemin de chaque tracé et (2) les contacts entre tracés voisins.
 * Le dessin n'est jamais une image : tout reste exploitable mathématiquement.
 */
import { cellKey, keyX, keyY, type Pt } from "../grid";
import type { Gradient3, GradientSpace, GradientStops } from "../gradient";
import type { MetaballLayerSettings, RenderMode, SolidSettings } from "../project";

export interface Stroke {
  id: number;
  name: string;
  points: Pt[];
  colors: Gradient3;
  /** Positions des 3 stops du dégradé dans [0, 1]. */
  stops?: GradientStops;
  visible: boolean;
  locked: boolean;
  /** Per-layer rendering & shape settings (optional for backward compatibility). */
  renderMode?: RenderMode;
  solid?: SolidSettings;
  metaball?: MetaballLayerSettings;
  space?: GradientSpace;
}

export interface GraphNode {
  key: number;
  x: number;
  y: number;
  strokeIds: number[];
  neighbors: Set<number>;
}

export interface GraphEdge {
  a: number;
  b: number;
  /** Identifiant du tracé, ou null pour un simple contact entre tracés. */
  stroke: number | null;
}

export interface Graph {
  nodes: Map<number, GraphNode>;
  edges: GraphEdge[];
}

const NEIGHBORS4: Array<[number, number]> = [
  [1, 0],
  [0, 1],
];

export function buildGraph(strokes: Stroke[]): Graph {
  const nodes = new Map<number, GraphNode>();
  const edges: GraphEdge[] = [];
  const node = (x: number, y: number, id: number): GraphNode => {
    const key = cellKey(x, y);
    let n = nodes.get(key);
    if (!n) {
      n = { key, x, y, strokeIds: [], neighbors: new Set() };
      nodes.set(key, n);
    }
    if (!n.strokeIds.includes(id)) n.strokeIds.push(id);
    return n;
  };
  for (const s of strokes) {
    if (!s.visible) continue;
    let prev: GraphNode | null = null;
    for (const p of s.points) {
      const cur = node(p.x, p.y, s.id);
      if (prev && prev !== cur) {
        prev.neighbors.add(cur.key);
        cur.neighbors.add(prev.key);
        edges.push({ a: prev.key, b: cur.key, stroke: s.id });
      }
      prev = cur;
    }
  }
  // Contacts : cellules voisines (4-voisinage) appartenant à des tracés différents.
  for (const n of nodes.values()) {
    for (const [dx, dy] of NEIGHBORS4) {
      const m = nodes.get(cellKey(n.x + dx, n.y + dy));
      if (!m || n.neighbors.has(m.key)) continue;
      const shared = n.strokeIds.some((id) => m.strokeIds.includes(id));
      if (shared) continue;
      n.neighbors.add(m.key);
      m.neighbors.add(n.key);
      edges.push({ a: n.key, b: m.key, stroke: null });
    }
  }
  return { nodes, edges };
}

export const degree = (n: GraphNode): number => n.neighbors.size;

/** Nœuds d'extrémité (degré ≤ 1). */
export function endpoints(g: Graph): GraphNode[] {
  return [...g.nodes.values()].filter((n) => n.neighbors.size <= 1);
}

/** Intersections : cellule partagée par plusieurs tracés ou de degré ≥ 3. */
export function intersections(g: Graph): GraphNode[] {
  return [...g.nodes.values()].filter((n) => n.strokeIds.length > 1 || n.neighbors.size >= 3);
}

/** Composantes connexes (formes fusionnées). */
export function components(g: Graph): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const start of g.nodes.keys()) {
    if (seen.has(start)) continue;
    const comp: number[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const k = stack.pop() as number;
      comp.push(k);
      for (const nb of g.nodes.get(k)!.neighbors) {
        if (!seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    out.push(comp);
  }
  return out;
}

/** Tracé visible le plus haut (dernier dessiné) contenant la cellule. */
export function hitTest(strokes: Stroke[], x: number, y: number): Stroke | null {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const s = strokes[i];
    if (!s.visible) continue;
    for (const p of s.points) if (p.x === x && p.y === y) return s;
  }
  return null;
}

/** Tracé dont une extrémité est exactement la cellule (pour prolonger un tracé). */
export function findEndpointStroke(
  strokes: Stroke[],
  x: number,
  y: number
): { stroke: Stroke; atStart: boolean } | null {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const s = strokes[i];
    if (!s.visible || s.locked || s.points.length === 0) continue;
    const first = s.points[0];
    const last = s.points[s.points.length - 1];
    if (last.x === x && last.y === y) return { stroke: s, atStart: false };
    if (first.x === x && first.y === y) return { stroke: s, atStart: true };
  }
  return null;
}

/** Gomme : retire des cellules ; un tracé coupé se scinde en plusieurs tracés. */
export function eraseCells(
  strokes: Stroke[],
  cells: Set<number>,
  nextId: () => number
): { strokes: Stroke[]; changed: boolean } {
  let changed = false;
  const out: Stroke[] = [];
  for (const s of strokes) {
    if (s.locked || !s.visible || !s.points.some((p) => cells.has(cellKey(p.x, p.y)))) {
      out.push(s);
      continue;
    }
    changed = true;
    let piece: Pt[] = [];
    let first = true;
    const flush = () => {
      if (piece.length === 0) return;
      if (first) {
        out.push({ ...s, points: piece });
        first = false;
      } else {
        out.push({ ...s, id: nextId(), name: `Tracé ${out.length + 1}`, points: piece });
      }
      piece = [];
    };
    for (const p of s.points) {
      if (cells.has(cellKey(p.x, p.y))) flush();
      else piece.push(p);
    }
    flush();
  }
  return { strokes: out, changed };
}

export function translateStrokes(strokes: Stroke[], ids: Set<number>, dx: number, dy: number): Stroke[] {
  if (dx === 0 && dy === 0) return strokes;
  return strokes.map((s) =>
    ids.has(s.id) && !s.locked ? { ...s, points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } : s
  );
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Boîte englobante en unités monde (cellules pleines), ou null si vide. */
export function bboxOf(strokes: Stroke[], onlyVisible = true): BBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    if (onlyVisible && !s.visible) continue;
    for (const p of s.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + 1);
      maxY = Math.max(maxY, p.y + 1);
    }
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

export const cellsOfStroke = (s: Stroke): Array<{ x: number; y: number; key: number }> =>
  s.points.map((p) => ({ x: p.x, y: p.y, key: cellKey(p.x, p.y) }));

export { keyX, keyY };
