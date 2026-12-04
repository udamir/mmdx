// Auto layout used when metadata has no positions: Mermaid's (dagre, layout/dagre.ts), so a diagram without stored
// positions is arranged as stock Mermaid arranges it. nodes: [{id, w, h}], edges: [{from, to, minlen, label}].
// Returns Map id → {x, y} (centres), the top-left of the drawing at (60, 60).
//
// Past Mermaid's own limit (500 edges) the small layered (Sugiyama-style) engine of the prototype (`layout.js`) lays
// the graph out instead: there is no Mermaid layout to match, dagre's network simplex and crossing reduction grow
// faster than linearly (a 1 000-node graph takes seconds), and a pathological input (§12) must not freeze the page.
// That engine is hardened:
// - both depth-first passes (cycle breaking, longest-path ranking) are iterative, so a 10 000-node chain does not
//   overflow the stack;
// - `minlen` is clamped to MAX_MINLEN and the total number of virtual nodes to MAX_VIRTUAL (an edge that would go
//   over the budget is not split: it still constrains ranks, it just is not kept straight by the ordering pass);
// - no `Math.min(...arr)` / `Math.max(...arr)` spreads;
// - ties are broken by insertion order (stable sort, Map iteration order), so the result is deterministic.
import type { Point, Rect } from '../types.js';
import { dagreLayout } from './dagre.js';

export interface LayoutNode {
  id: string;
  w: number;
  h: number;
  /** Enclosing group ids, outermost first (the own engine keeps a group's members together). */
  path?: readonly string[];
  /** The cluster holding it (`LayeredRoutes.clusters`). */
  cluster?: string | null | undefined;
  /** Its place in dagre's input order, with the clusters' (tie breaks; default: input order, after the clusters). */
  seq?: number | undefined;
}

export interface LayoutEdge {
  from: string | null;
  to: string | null;
  minlen?: number;
  /** The label's box: the edge leaves room for it (Mermaid's edge labels). */
  label?: { w: number; h: number } | undefined;
}

export interface LayeredOptions {
  dir?: 'TB' | 'BT' | 'LR' | 'RL';
  rankSep?: number;
  nodeSep?: number;
  groupGap?: number;
}

/**
 * Optional extra output (the compound layout, T07): where the virtual nodes of each long edge were placed, keyed by
 * the edge's index in the input, in order from `from` to `to` (an edge reversed to break a cycle too). These are the
 * points the ordering kept free for the edge: a router can draw the line through them. Asking for it changes nothing
 * in the result.
 */
export interface LayeredRoutes {
  routes?: Map<number, Point[]>;
  /**
   * Clusters (the compound layout's containers laid out in their parent's graph, as Mermaid lays out a subgraph linked
   * from outside): the nodes name theirs in `LayoutNode.cluster`, and each cluster's rect (top-left) comes back in
   * `rects`. The own engine keeps a cluster's members together and gives it their box plus `CLUSTER_PAD`.
   */
  clusters?: readonly { id: string; parent?: string | null | undefined; seq?: number | undefined }[];
  rects?: Map<string, Rect>;
}

/** The own engine's room around a cluster's members (dagre's own: the border nodes' separation). */
const CLUSTER_PAD = 30;

/** Past this many edges the own layered engine lays a graph out instead of dagre: Mermaid draws no flowchart with more (its `maxEdges`), so there is no Mermaid layout to match, and dagre would take seconds. */
const DAGRE_MAX_EDGES = 500;
/** The same for nodes plus edges. */
const DAGRE_MAX = 1500;
/** Longest edge, in ranks (Mermaid's `---->` adds one rank per extra dash; nobody needs 50). */
const MAX_MINLEN = 50;
/** Virtual nodes over all edges; past this, long edges are no longer split. */
export const MAX_VIRTUAL = 20_000;

interface DEdge {
  from: string;
  to: string;
  minlen: number;
}

const EMPTY: readonly string[] = [];

export function layered(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[], opts: LayeredOptions = {}, extra?: LayeredRoutes): Map<string, Point> {
  if (!dagreFits(nodes.length, edges)) return withClusterBoxes(nodes, ownLayered(clusterPaths(nodes, extra?.clusters), edges, opts, extra), extra);
  const { dir = 'TB', rankSep = 50, nodeSep = 50 } = opts;
  const dn = nodes.map((n) => ({ id: n.id, w: n.w, h: n.h, parent: n.cluster, seq: n.seq }));
  const r = dagreLayout(dn, extra?.clusters ?? [], edges.filter((e): e is LayoutEdge & { from: string; to: string } => e.from !== null && e.to !== null).map(clampEdge), { dir, rankSep, nodeSep });
  let minX = Infinity, minY = Infinity;
  for (const n of nodes) {
    const p = r.nodes.get(n.id);
    if (!p) continue;
    minX = Math.min(minX, p.x - n.w / 2);
    minY = Math.min(minY, p.y - n.h / 2);
  }
  for (const b of r.clusters.values()) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
  }
  const dx = 60 - minX, dy = 60 - minY;
  const res = new Map<string, Point>();
  for (const [id, p] of r.nodes) res.set(id, { x: p.x + dx, y: p.y + dy });
  if (extra?.rects) for (const [id, b] of r.clusters) extra.rects.set(id, { ...b, x: b.x + dx, y: b.y + dy });
  if (extra?.routes) {
    // the points of a long edge at the ranks it passes (dagre's dummies sit at every half rank: its ranks are doubled to
    // make room for labels), as the own engine's virtual nodes; an edge to the next rank has none
    let k = 0;
    edges.forEach((e, i) => {
      if (e.from === null || e.to === null) return;
      const pts = r.points.get(k++);
      if (!pts || pts.length < 3) return;
      const at = pts.length % 2 ? pts.filter((_, j) => j % 2 === 1) : pts;
      extra.routes!.set(i, at.map((p) => ({ x: p.x + dx, y: p.y + dy })));
    });
  }
  return res;
}

/** For the own engine: each node's `path` from its clusters (outermost first). */
function clusterPaths(nodes: readonly LayoutNode[], clusters: LayeredRoutes['clusters']): readonly LayoutNode[] {
  if (!clusters?.length) return nodes;
  const parent = new Map(clusters.map((c) => [c.id, c.parent ?? null]));
  return nodes.map((n) => {
    const path: string[] = [];
    for (let c = n.cluster ?? null; c !== null && parent.has(c) && !path.includes(c); c = parent.get(c) ?? null) path.unshift(c);
    return path.length ? { ...n, path } : n;
  });
}

/** For the own engine: each cluster's rect, its members' box plus CLUSTER_PAD (nested clusters inside). */
function withClusterBoxes(nodes: readonly LayoutNode[], pos: Map<string, Point>, extra: LayeredRoutes | undefined): Map<string, Point> {
  if (!extra?.clusters?.length || !extra.rects) return pos;
  const box = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  for (const n of clusterPaths(nodes, extra.clusters)) {
    const p = pos.get(n.id);
    if (!p) continue;
    (n.path ?? EMPTY).forEach((c, i, path) => {
      const pad = CLUSTER_PAD * (path.length - i);
      const b = box.get(c) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      box.set(c, { x0: Math.min(b.x0, p.x - n.w / 2 - pad), y0: Math.min(b.y0, p.y - n.h / 2 - pad), x1: Math.max(b.x1, p.x + n.w / 2 + pad), y1: Math.max(b.y1, p.y + n.h / 2 + pad) });
    });
  }
  for (const [c, b] of box) extra.rects.set(c, { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 });
  return pos;
}

/** An edge's `minlen` cut to MAX_MINLEN (as both engines read it). */
function clampEdge<E extends { minlen?: number | undefined }>(e: E): E {
  const ml = Number.isFinite(e.minlen) ? Math.trunc(e.minlen ?? 1) : 1;
  return { ...e, minlen: Math.max(1, Math.min(MAX_MINLEN, ml || 1)) };
}

/** True when dagre lays the graph out: at most DAGRE_MAX_EDGES edges and DAGRE_MAX nodes and edges, and the dummy nodes of its long edges (two per rank: dagre doubles the ranks) within MAX_VIRTUAL. */
function dagreFits(nodes: number, edges: readonly { minlen?: number | undefined }[]): boolean {
  if (edges.length > DAGRE_MAX_EDGES || nodes + edges.length > DAGRE_MAX) return false;
  let dummies = 0;
  for (const e of edges) dummies += 2 * clampEdge(e).minlen!;
  return dummies <= MAX_VIRTUAL;
}

/** The prototype's layered engine, for graphs past what dagre takes (`dagreFits`). */
function ownLayered(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[], opts: LayeredOptions, extra?: LayeredRoutes): Map<string, Point> {
  const { dir = 'TB', rankSep = 50, nodeSep = 50, groupGap = 50 } = opts;
  const horizontal = dir === 'LR' || dir === 'RL';
  const ids = nodes.map((n) => n.id);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const E: DEdge[] = [];
  /** E[i]'s index in the input. */
  const srcIdx: number[] = [];
  edges.forEach((e, k) => {
    if (e.from === null || e.to === null || !byId.has(e.from) || !byId.has(e.to) || e.from === e.to) return;
    const ml = Number.isFinite(e.minlen) ? Math.trunc(e.minlen ?? 1) : 1;
    E.push({ from: e.from, to: e.to, minlen: Math.max(1, Math.min(MAX_MINLEN, ml || 1)) });
    srcIdx.push(k);
  });

  // 1. Break cycles (DFS back edges get reversed). Iterative DFS, visiting out-edges in order like the recursion.
  const out = new Map<string, number[]>(ids.map((i) => [i, []]));
  E.forEach((e, i) => out.get(e.from)!.push(i));
  const state = new Map<string, number>();
  const reversed = new Set<number>();
  for (const root of ids) {
    if (state.get(root)) continue;
    const stack: { v: string; k: number }[] = [{ v: root, k: 0 }];
    state.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const outs = out.get(top.v)!;
      if (top.k >= outs.length) {
        state.set(top.v, 2);
        stack.pop();
        continue;
      }
      const i = outs[top.k++]!;
      const w = E[i]!.to;
      const s = state.get(w);
      if (s === 1) reversed.add(i);
      else if (!s) {
        state.set(w, 1);
        stack.push({ v: w, k: 0 });
      }
    }
  }
  const DE: DEdge[] = E.map((e, i) => (reversed.has(i) ? { from: e.to, to: e.from, minlen: e.minlen } : e));

  // 2. Rank by longest path, then pull sources down next to their successors.
  const preds = new Map<string, DEdge[]>(ids.map((i) => [i, []]));
  const succs = new Map<string, DEdge[]>(ids.map((i) => [i, []]));
  for (const e of DE) {
    preds.get(e.to)!.push(e);
    succs.get(e.from)!.push(e);
  }
  const rank = new Map<string, number>();
  // post-order over predecessors (the prototype's memoized recursive `visit`, made iterative)
  for (const root of ids) {
    if (rank.has(root)) continue;
    rank.set(root, 0);
    const stack: { v: string; k: number }[] = [{ v: root, k: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const ps = preds.get(top.v)!;
      if (top.k < ps.length) {
        const u = ps[top.k++]!.from;
        if (!rank.has(u)) {
          rank.set(u, 0); // guard, as in the prototype (the graph is acyclic after step 1)
          stack.push({ v: u, k: 0 });
        }
        continue;
      }
      let r = 0;
      for (const e of ps) r = Math.max(r, rank.get(e.from)! + e.minlen);
      rank.set(top.v, r);
      stack.pop();
    }
  }
  for (const v of ids) {
    const ss = succs.get(v)!;
    if (preds.get(v)!.length || !ss.length) continue;
    let m = Infinity;
    for (const e of ss) m = Math.min(m, rank.get(e.to)! - e.minlen);
    rank.set(v, Math.max(0, m));
  }

  // 3. Virtual nodes for long edges so ordering keeps them straight.
  const layers: string[][] = [];
  const put = (id: string, r: number): void => {
    (layers[r] ??= []).push(id);
  };
  for (const v of ids) put(v, rank.get(v)!);
  const vnodes = new Map<string, readonly string[]>();
  const adjUp = new Map<string, string[]>();
  const adjDown = new Map<string, string[]>();
  const link = (a: string, b: string): void => {
    let d = adjDown.get(a);
    if (!d) adjDown.set(a, (d = []));
    d.push(b);
    let u = adjUp.get(b);
    if (!u) adjUp.set(b, (u = []));
    u.push(a);
  };
  let vc = 0, vn = 0;
  /** The virtual nodes of DE[i], from its `from` (only when asked for). */
  const chains: string[][] | null = extra?.routes ? [] : null;
  DE.forEach((e, i) => {
    let prev = e.from;
    const r0 = rank.get(e.from)!, r1 = rank.get(e.to)!;
    if (r1 - r0 - 1 > 0 && vc + (r1 - r0 - 1) <= MAX_VIRTUAL) {
      const chain: string[] = [];
      for (let r = r0 + 1; r < r1; r++, vc++) {
        // virtual ids skip the ids of real nodes: `__v0` is a valid Mermaid id, a quoted ER entity name can be anything
        let vid: string;
        do vid = `__v${vn++}`;
        while (byId.has(vid));
        vnodes.set(vid, byId.get(e.from)!.path ?? EMPTY);
        put(vid, r);
        link(prev, vid);
        prev = vid;
        chain.push(vid);
      }
      if (chains) chains[i] = chain;
    }
    link(prev, e.to);
  });
  for (let r = 0; r < layers.length; r++) layers[r] ??= [];
  const pathOf = (id: string): readonly string[] => byId.get(id)?.path ?? vnodes.get(id) ?? EMPTY;
  const size = (id: string): { a: number; b: number } => {
    const n = byId.get(id);
    if (!n) return { a: 10, b: 10 };
    return horizontal ? { a: n.h, b: n.w } : { a: n.w, b: n.h }; // a = along layer, b = across
  };

  // 4. Ordering: barycenter sweeps, keeping groups contiguous.
  const pos = new Map<string, number>();
  for (const L of layers) L.forEach((id, i) => pos.set(id, i));
  const sortLayer = (L: string[], nbrs: Map<string, string[]>): void => {
    const bc = new Map<string, number>();
    for (const id of L) {
      const ns = nbrs.get(id) ?? EMPTY;
      let s = 0;
      for (const n of ns) s += pos.get(n)!;
      bc.set(id, ns.length ? s / ns.length : pos.get(id)!);
    }
    const groupAvg = new Map<string, [number, number]>();
    for (const id of L)
      pathOf(id).forEach((g, depth) => {
        const k = `${depth}:${g}`;
        const a = groupAvg.get(k) ?? [0, 0];
        groupAvg.set(k, [a[0] + bc.get(id)!, a[1] + 1]);
      });
    const key = (id: string, depth: number): [number, string] => {
      const p = pathOf(id);
      if (depth < p.length) {
        const a = groupAvg.get(`${depth}:${p[depth]}`)!;
        return [a[0] / a[1], p[depth]!];
      }
      return [bc.get(id)!, id];
    };
    // each (id, depth) key computed the first time a comparison needs it, then kept for the sort (P22, BUG-002): most
    // comparisons decide at depth 0, so an eager table of every depth cost more than the comparisons it saved; past an
    // id's path a key stays the id's own
    const keys = new Map<string, [number, string][]>();
    const keyAt = (id: string, d: number): [number, string] => {
      const at = Math.min(d, 5, pathOf(id).length);
      let k = keys.get(id);
      if (!k) keys.set(id, (k = []));
      return (k[at] ??= key(id, at));
    };
    L.sort((x, y) => {
      for (let d = 0; d < 6; d++) {
        const [kx, ix] = keyAt(x, d), [ky, iy] = keyAt(y, d);
        if (ix === iy) {
          if (d >= Math.max(pathOf(x).length, pathOf(y).length)) break;
          continue;
        }
        return kx - ky || (ix < iy ? -1 : 1);
      }
      return bc.get(x)! - bc.get(y)!;
    });
    L.forEach((id, i) => pos.set(id, i));
  };
  for (let it = 0; it < 8; it++) {
    if (it % 2 === 0) for (let r = 1; r < layers.length; r++) sortLayer(layers[r]!, adjUp);
    else for (let r = layers.length - 2; r >= 0; r--) sortLayer(layers[r]!, adjDown);
  }

  // 5. Coordinates along the layer: pack, then relax towards neighbours.
  const coord = new Map<string, number>();
  const gap = (x: string, y: string): number => {
    const px = pathOf(x), py = pathOf(y);
    let shared = 0;
    while (shared < px.length && shared < py.length && px[shared] === py[shared]) shared++;
    const diff = Math.max(px.length, py.length) - shared;
    return nodeSep + (diff ? groupGap * Math.min(diff, 2) : 0);
  };
  const pack = (L: string[], desired: Map<string, number>): void => {
    for (let i = 0; i < L.length; i++) {
      const id = L[i]!;
      let c = desired.get(id)!;
      if (i > 0) {
        const p = L[i - 1]!;
        const min = coord.get(p)! + size(p).a / 2 + gap(p, id) + size(id).a / 2;
        c = Math.max(c, min);
      }
      coord.set(id, c);
    }
    // shift back so the mean displacement is zero
    let s = 0;
    for (const id of L) s += coord.get(id)! - desired.get(id)!;
    const shift = s / (L.length || 1);
    for (const id of L) coord.set(id, coord.get(id)! - shift);
  };
  for (const L of layers) {
    let c = 0;
    const d = new Map<string, number>();
    for (const id of L) {
      d.set(id, c + size(id).a / 2);
      c += size(id).a + nodeSep;
    }
    pack(L, d);
  }
  for (let it = 0; it < 6; it++) {
    for (let k = 0; k < layers.length; k++) {
      const L = layers[it % 2 === 0 ? k : layers.length - 1 - k]!;
      const d = new Map<string, number>();
      for (const id of L) {
        const up = adjUp.get(id) ?? EMPTY, down = adjDown.get(id) ?? EMPTY;
        const n = up.length + down.length;
        let s = 0;
        for (const x of up) s += coord.get(x)!;
        for (const x of down) s += coord.get(x)!;
        d.set(id, n ? s / n : coord.get(id)!);
      }
      pack(L, d);
    }
  }

  // 6. Coordinates across layers.
  const res = new Map<string, Point>();
  const vres = new Map<string, Point>();
  let offset = 0;
  for (const L of layers) {
    let thick = 0;
    for (const id of L) thick = Math.max(thick, size(id).b);
    for (const id of L) {
      const a = coord.get(id)!, b = offset + thick / 2;
      if (byId.has(id)) res.set(id, horizontal ? { x: b, y: a } : { x: a, y: b });
      else if (chains) vres.set(id, horizontal ? { x: b, y: a } : { x: a, y: b });
    }
    offset += thick + rankSep;
  }
  // Flip for BT / RL, then normalize to positive coordinates.
  let minX = Infinity, minY = Infinity;
  for (const [id, p] of res) {
    if (dir === 'BT') p.y = -p.y;
    if (dir === 'RL') p.x = -p.x;
    const n = byId.get(id)!;
    minX = Math.min(minX, p.x - n.w / 2);
    minY = Math.min(minY, p.y - n.h / 2);
  }
  for (const p of res.values()) {
    p.x += 60 - minX;
    p.y += 60 - minY;
  }
  if (chains && extra?.routes) {
    for (const p of vres.values()) {
      if (dir === 'BT') p.y = -p.y;
      if (dir === 'RL') p.x = -p.x;
      p.x += 60 - minX;
      p.y += 60 - minY;
    }
    chains.forEach((chain, i) => {
      if (!chain?.length) return;
      const pts = chain.map((v) => vres.get(v)!);
      extra.routes!.set(srcIdx[i]!, reversed.has(i) ? pts.reverse() : pts);
    });
  }
  return res;
}
