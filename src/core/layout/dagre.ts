// Mermaid's layout engine: the dagre of `dagre-d3-es` (the build stock Mermaid ships), set up as Mermaid's dagre
// renderer sets it up (rendering-util/layout-algorithms/dagre): a compound multigraph, `marginx` / `marginy` 8, the
// spacing as given, every edge's label a box in the middle of the edge (`labelpos: 'c'`), and an edge from a node to
// itself drawn through two 10 × 10 dummy nodes (`A---A---1`, `A---A---2`), which take their room in the layout.
//
// The ids given to dagre are our own (`n0`, `n1`, …): item ids are user input (`__proto__`, `constructor`, any quoted
// ER name), dagre keeps them as object keys. Insertion order is the input order, as Mermaid's (it decides dagre's
// initial order and its tie breaks), so the same input gives the same output.
import { layout as runDagre } from 'dagre-d3-es/src/dagre/index.js';
import { Graph } from 'dagre-d3-es/src/graphlib/index.js';
import type { Point, Rect } from '../types.js';

export type DagreDir = 'TB' | 'BT' | 'LR' | 'RL';

export interface DagreNode {
  id: string;
  w: number;
  h: number;
  /** The cluster holding it (a `DagreCluster` id), none: the graph itself. */
  parent?: string | null | undefined;
  /** Its place in the order nodes and clusters go into dagre (its tie breaks; default: after those with one, in input order). */
  seq?: number | undefined;
}

export interface DagreCluster {
  id: string;
  parent?: string | null | undefined;
  seq?: number | undefined;
}

export interface DagreEdge {
  from: string;
  to: string;
  minlen?: number | undefined;
  /** The label's box (the edge leaves room for it in the middle). */
  label?: { w: number; h: number } | undefined;
}

export interface DagreOptions {
  dir?: DagreDir;
  rankSep?: number;
  nodeSep?: number;
}

export interface DagreResult {
  /** Node centres. */
  nodes: Map<string, Point>;
  /** Cluster rects (top-left). */
  clusters: Map<string, Rect>;
  /** Per edge (by its index in the input), the points dagre routed it through between its ends, from `from` to `to`. */
  points: Map<number, Point[]>;
}

interface NodeLabel {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

interface EdgeLabel {
  minlen: number;
  width: number;
  height: number;
  labelpos: 'c';
  points?: Point[];
}

interface DGraph {
  setGraph(label: object): DGraph;
  setDefaultEdgeLabel(f: () => object): DGraph;
  setNode(v: string, label: object): DGraph;
  setParent(v: string, parent: string): DGraph;
  setEdge(v: string, w: string, label: object, name: string): DGraph;
  node(v: string): NodeLabel | undefined;
  edge(v: string, w: string, name: string): EdgeLabel | undefined;
}

/** dagre's layout of nodes in nested clusters; edges with a missing end are left out. */
export function dagreLayout(nodes: readonly DagreNode[], clusters: readonly DagreCluster[], edges: readonly DagreEdge[], opts: DagreOptions = {}): DagreResult {
  const { dir = 'TB', rankSep = 50, nodeSep = 50 } = opts;
  const g = new (Graph as unknown as new (o: object) => DGraph)({ multigraph: true, compound: true })
    .setGraph({ rankdir: dir, nodesep: nodeSep, ranksep: rankSep, marginx: 8, marginy: 8 })
    .setDefaultEdgeLabel(() => ({}));
  const key = new Map<string, string>();
  let k = 0;
  const own = (id: string): string => {
    let v = key.get(id);
    if (v === undefined) key.set(id, (v = `n${k++}`));
    return v;
  };
  // a cluster that would be its own ancestor stays at the top level
  const declared = new Set(clusters.map((c) => c.id));
  const cparent = new Map<string, string | null>();
  for (const c of clusters) if (!cparent.has(c.id)) cparent.set(c.id, c.parent != null && declared.has(c.parent) && c.parent !== c.id ? c.parent : null);
  for (const c of declared) {
    const seen = new Set([c]);
    for (let p = cparent.get(c) ?? null; p !== null; p = cparent.get(p) ?? null) {
      if (seen.has(p)) {
        cparent.set(c, null);
        break;
      }
      seen.add(p);
    }
  }
  // only clusters holding a node (an empty compound node is not something dagre lays out)
  const clusterIds = new Set<string>();
  for (const n of nodes) for (let c = n.parent != null && declared.has(n.parent) ? n.parent : null; c !== null && !clusterIds.has(c); c = cparent.get(c) ?? null) clusterIds.add(c);
  // nodes and clusters into dagre in `seq` order, each with its parent, as Mermaid adds them (subgraphs, then nodes)
  const nodeIds = new Map<string, DagreNode>();
  const all: { id: string; seq: number; i: number; node?: DagreNode }[] = [];
  clusters.forEach((c, i) => {
    if (clusterIds.has(c.id) && !all.some((x) => !x.node && x.id === c.id)) all.push({ id: c.id, seq: c.seq ?? Infinity, i });
  });
  nodes.forEach((n, i) => {
    if (nodeIds.has(n.id) || clusterIds.has(n.id)) return;
    nodeIds.set(n.id, n);
    all.push({ id: n.id, seq: n.seq ?? Infinity, i: clusters.length + i, node: n });
  });
  all.sort((a, b) => a.seq - b.seq || a.i - b.i);
  for (const x of all) {
    if (x.node) g.setNode(own(x.id), { width: x.node.w, height: x.node.h });
    else g.setNode(own(x.id), {});
    const p = x.node ? (x.node.parent != null && clusterIds.has(x.node.parent) ? x.node.parent : null) : (cparent.get(x.id) ?? null);
    if (p !== null) g.setParent(own(x.id), own(p));
  }
  const named: { i: number; v: string; w: string; name: string }[] = [];
  edges.forEach((e, i) => {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) return;
    const ml = Number.isFinite(e.minlen) ? Math.max(1, Math.trunc(e.minlen ?? 1) || 1) : 1;
    const label = { minlen: ml, width: e.label?.w ?? 0, height: e.label?.h ?? 0, labelpos: 'c' as const };
    const v = own(e.from), w = own(e.to);
    if (e.from === e.to) {
      // Mermaid's self-loop: two small nodes beside the node, in its cluster, and three edges through them
      const s1 = `${v}~${i}~1`, s2 = `${v}~${i}~2`;
      const parent = nodeIds.get(e.from)!.parent;
      for (const s of [s1, s2]) {
        g.setNode(s, { width: 10, height: 10 });
        if (parent != null && clusterIds.has(parent)) g.setParent(s, own(parent));
      }
      g.setEdge(v, s1, { ...label, width: 0, height: 0 }, `e${i}~0`);
      g.setEdge(s1, s2, label, `e${i}~1`);
      g.setEdge(s2, v, { ...label, width: 0, height: 0 }, `e${i}~2`);
      return;
    }
    g.setEdge(v, w, label, `e${i}`);
    named.push({ i, v, w, name: `e${i}` });
  });
  runDagre(g, undefined);
  const res: DagreResult = { nodes: new Map(), clusters: new Map(), points: new Map() };
  for (const id of nodeIds.keys()) {
    const n = g.node(own(id))!;
    res.nodes.set(id, { x: n.x ?? 0, y: n.y ?? 0 });
  }
  for (const id of clusterIds) {
    const n = g.node(own(id))!;
    if (n.x === undefined || n.y === undefined) continue; // an empty cluster
    res.clusters.set(id, { x: n.x - n.width / 2, y: n.y - n.height / 2, w: n.width, h: n.height });
  }
  for (const { i, v, w, name } of named) {
    const pts = g.edge(v, w, name)?.points;
    if (pts && pts.length > 2) res.points.set(i, pts.slice(1, -1).map((p) => ({ x: p.x, y: p.y })));
  }
  return res;
}
