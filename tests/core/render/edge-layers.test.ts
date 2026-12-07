// Connector layers: a connector (flowchart edge, state transition, ER relationship, sequence message, mindmap branch)
// is drawn on the layer of the items it joins. A container (subgraph, composite state, ER group) is drawn as one unit
// with everything inside it, in its place among its siblings: its frame, the containers in it, the connectors of its
// layer, its own items, the connectors' labels. A connector belongs to the layer of its higher end (the one drawn
// later): above the fill of every container holding either end, above the containers of that layer (with all they
// hold), under that layer's own items, never between a container's frame and its contents, its label with it.
// The checks read only the scene order (what the SVG paints, and so what the pointer hits) and the model's own
// containment (`parents`, `connectors`), so they hold for any renderer, examples, random documents, z-order moves
// and the diff's pictures.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createContext } from '../../../src/core/context.js';
import { renderDiff } from '../../../src/core/diff/all.js';
import '../../../src/core/kinds/all-ops.js';
import { hiddenByLayers } from '../../../src/core/layers.js';
import { ALL_VIEW_KINDS } from '../../../src/core/kinds/all.js';
import type { DiagramModel } from '../../../src/core/model.js';
import { orderStep } from '../../../src/core/ops/order.js';
import type { RenderResult } from '../../../src/core/render/types.js';
import { stackScene } from '../../../src/core/render/stack.js';
import { itemGroup } from '../../../src/core/render/common.js';
import type { SceneNode } from '../../../src/core/scene/types.js';
import { rng, randomEr, randomFlowchart, randomSequence, randomState } from '../../fixtures/order-docs.js';
import { EXAMPLES, renderProd } from './helpers.js';

type Ref = { readonly kind: string; readonly id: string };

/** The fusion-services example as it was laid out when the crossing was reported (the example no longer crosses there). */
const FUSION_CROSSING = readFileSync(join(__dirname, '../../fixtures/fusion-services-crossing.mmdx'), 'utf8');
const K = (r: Ref): string => `${r.kind}:${r.id}`;

/** The kinds whose containers stack with their contents (sequence boxes and blocks are backgrounds; a mindmap has none). */
const NESTED = new Set(['flowchart', 'state', 'er']);

interface Drawn {
  /** Item key → index of its main group in the scene (`key` = the item key). */
  main: Map<string, number>;
  /** Item key → every index of its groups (main and parts: an edge's label, a branch, a note's line). */
  all: Map<string, number[]>;
  /** Item key → index of each part by its name (`label`, `branch`, `line`, `foot`). */
  parts: Map<string, Map<string, number>>;
}

function drawnOf(body: readonly SceneNode[]): Drawn {
  const d: Drawn = { main: new Map(), all: new Map(), parts: new Map() };
  body.forEach((n, i) => {
    if (n.t !== 'g' || !n.item) return;
    const k = K(n.item);
    (d.all.get(k) ?? d.all.set(k, []).get(k)!).push(i);
    if (n.key === k) d.main.set(k, i);
    else if (n.key) (d.parts.get(k) ?? d.parts.set(k, new Map()).get(k)!).set(n.key.slice(0, n.key.indexOf(':')), i);
  });
  return d;
}

interface Structure {
  parent: Map<string, string>;
  containers: Set<string>;
  connectors: { key: string; from: Ref; to: Ref }[];
}

function structureOf(model: DiagramModel): Structure {
  const kind = model.type ? ALL_VIEW_KINDS[model.type] : undefined;
  const m = model as never;
  const parent = new Map<string, string>(), containers = new Set<string>();
  for (const [c, p] of kind?.parents(m) ?? []) {
    parent.set(K(c), K(p));
    containers.add(K(p));
  }
  if (model.type === 'flowchart' || model.type === 'state' || model.type === 'er') for (const id of model.groups.keys()) containers.add(`group:${id}`);
  // a state's note is drawn beside its state, in the composite that holds the state
  if (model.type === 'state')
    for (const n of model.notes) {
      const p = parent.get(`node:${n.target}`) ?? parent.get(`group:${n.target}`);
      if (p) parent.set(`note:${n.id}`, p);
    }
  const connectors = (kind?.connectors(m) ?? []).map((c) => ({ key: K(c.ref), from: c.from, to: c.to }));
  return { parent, containers, connectors };
}

/** The containers holding an item, innermost first (a cycle stops). */
function ancestors(S: Structure, k: string): string[] {
  const out: string[] = [];
  for (let p = S.parent.get(k); p && !out.includes(p) && out.length < 256; p = S.parent.get(p)) out.push(p);
  return out;
}

/**
 * Every way the scene breaks the rule, as readable lines (empty: none). `nested`: the kind's containers stack with
 * their contents (flowchart, state, ER).
 */
function layerViolations(model: DiagramModel, body: readonly SceneNode[]): string[] {
  const D = drawnOf(body), S = structureOf(model);
  const nested = NESTED.has(model.type ?? '');
  const bad: string[] = [];
  const isDrawnContainer = (k: string): boolean => S.containers.has(k) && D.main.has(k);
  // an end that is not drawn (an empty subgraph) counts as its nearest drawn container
  const resolve = (r: Ref): string | null => {
    for (const k of [K(r), `group:${r.id}`, `node:${r.id}`, `entity:${r.id}`]) if (D.main.has(k)) return k;
    return ancestors(S, K(r)).find((a) => D.main.has(a)) ?? null;
  };
  /** The nearest drawn container holding `k` (null: the diagram itself). */
  const holder = (k: string): string | null => ancestors(S, k).find((a) => D.main.has(a)) ?? null;
  // the non-connector items drawn, and each container's unit: its frame and every item inside it at any depth
  const connectorKeys = new Set(S.connectors.map((c) => c.key));
  const items = [...D.all.keys()].filter((k) => !connectorKeys.has(k));
  const unit = new Map<string, number[]>();
  for (const k of items)
    for (const a of [...(S.containers.has(k) ? [k] : []), ...ancestors(S, k)]) if (D.main.has(a)) (unit.get(a) ?? unit.set(a, []).get(a)!).push(...D.all.get(k)!);
  const span = (k: string): [number, number] => {
    const u = unit.get(k)!;
    return [Math.min(...u), Math.max(...u)];
  };

  for (const c of S.connectors) {
    const at = D.all.get(c.key);
    if (!at?.length) continue;
    const name = c.key;
    const a = resolve(c.from), b = resolve(c.to);
    // the label (and any other part) after the line itself
    const stroke = D.main.get(c.key);
    for (const [part, i] of D.parts.get(c.key) ?? []) if (stroke !== undefined && i < stroke) bad.push(`${name}: its ${part} is under its line`);
    const ends = [a, b].filter((x): x is string => x !== null);
    // 1. above the fill of every container holding either end (an end that is a container too), and of every
    //    container holding the connector itself (a sequence block)
    const holders = new Set<string>([...ends.flatMap((e) => [...(isDrawnContainer(e) ? [e] : []), ...ancestors(S, e)]), ...ancestors(S, c.key)]);
    for (const h of holders) {
      const f = D.main.get(h);
      if (f !== undefined && at.some((i) => i < f)) bad.push(`${name}: under the fill of ${h}, which holds an end`);
    }
    if (!nested || !ends.length) continue;
    // 2. never between a container's frame and its contents: under all of a container or over all of it
    for (const g of unit.keys()) {
      if (holders.has(g)) continue;
      const [f, l] = span(g);
      if (at.some((i) => i > f && i < l)) bad.push(`${name}: inside the unit of ${g}, which holds neither end (${f}..${l}, at ${at.join(',')})`);
    }
    // 3. on the layer of the higher end: above the containers of that layer (with all they hold), under that layer's
    //    own items, and ordered against everything outside the layer as the layer itself is
    const h = ends.reduce((x, y) => ((D.main.get(y) ?? -1) > (D.main.get(x) ?? -1) ? y : x));
    const L = holder(h);
    for (const k of items) {
      if (holder(k) !== L) continue;
      const i = D.main.get(k);
      if (i === undefined) continue;
      if (isDrawnContainer(k)) {
        const [, l] = span(k);
        if (at.some((j) => j < l)) bad.push(`${name}: under the container ${k} of its layer ${L ?? '(diagram)'}`);
      } else if (stroke !== undefined && stroke > i) bad.push(`${name}: over the item ${k} of its layer ${L ?? '(diagram)'}`);
    }
    if (L) {
      const [f, l] = span(L);
      for (const k of items) {
        if (ancestors(S, k).includes(L) || k === L) continue;
        for (const i of D.all.get(k)!) {
          const wrong = at.some((j) => Math.sign(j - i) !== Math.sign(f - i) || Math.sign(j - i) !== Math.sign(l - i));
          if (wrong && !(i > f && i < l)) bad.push(`${name}: not on the layer of ${L} against ${k}`);
        }
      }
    }
  }
  // a mindmap: a branch under the node it leads to and under its parent
  if (model.type === 'mindmap')
    for (const [k, parts] of D.parts) {
      const br = parts.get('branch'), own = D.main.get(k), parentId = model.nodes.get(k.slice(5))?.parent;
      const par = parentId ? D.main.get(`node:${parentId}`) : undefined;
      if (br !== undefined && ((own !== undefined && br > own) || (par !== undefined && br > par))) bad.push(`${k}: branch over a node it joins`);
    }
  return [...new Set(bad)];
}

const orderOf = (body: readonly SceneNode[]): string[] =>
  body.flatMap((n) => (n.t === 'g' && n.item ? [n.key ?? K(n.item)] : []));
const pos = (body: readonly SceneNode[], key: string): number => orderOf(body).indexOf(key);

/** Renders and checks; returns the render. */
function checked(src: string): { model: DiagramModel; result: RenderResult; order: string[] } {
  const { model, result } = renderProd(src);
  expect(layerViolations(model, result.body), src).toEqual([]);
  return { model, result, order: orderOf(result.body) };
}

describe('flowchart connectors are on the layer of their ends', () => {
  it('two nodes in one subgraph: above its fill, under both nodes, the label with them', () => {
    const { order } = checked('flowchart LR\n  subgraph G\n    a -->|x| b\n  end\n  c --> d\n');
    const at = (k: string) => order.indexOf(k);
    expect(at('edge:a->b')).toBeGreaterThan(at('group:G'));
    expect(at('edge:a->b')).toBeLessThan(at('node:a'));
    expect(at('label:edge:a->b')).toBeGreaterThan(at('node:b'));
    // the diagram's own edge is over the whole subgraph
    expect(at('edge:c->d')).toBeGreaterThan(at('label:edge:a->b'));
  });

  it('nodes in sibling subgraphs: on the later subgraph’s layer, over the whole earlier one', () => {
    const { order } = checked('flowchart LR\n  subgraph G1\n    a\n    x\n  end\n  subgraph G2\n    b\n  end\n  a -->|go| b\n');
    const at = (k: string) => order.indexOf(k);
    expect(at('edge:a->b')).toBeGreaterThan(at('node:x'));
    expect(at('edge:a->b')).toBeGreaterThan(at('group:G2'));
    expect(at('edge:a->b')).toBeLessThan(at('node:b'));
    expect(at('label:edge:a->b')).toBeGreaterThan(at('node:b'));
  });

  it('an edge to a subgraph, and between two subgraphs: on the subgraphs’ layer, over them and all they hold', () => {
    const { order } = checked('flowchart LR\n  subgraph G1\n    a\n  end\n  subgraph G2\n    b\n  end\n  x --> G1\n  G1 --> G2\n');
    const at = (k: string) => order.indexOf(k);
    for (const e of ['edge:x->G1', 'edge:G1->G2']) {
      expect(at(e)).toBeGreaterThan(at('node:a'));
      expect(at(e)).toBeGreaterThan(at('node:b'));
      expect(at(e)).toBeLessThan(at('node:x'));
    }
  });

  it('nested subgraphs several levels deep, in every direction', () => {
    checked(`flowchart TB
  subgraph G1
    c
    subgraph G2
      subgraph G3
        a
      end
      e
    end
  end
  subgraph H1
    subgraph H2
      f
    end
  end
  b
  a --> b
  a --> c
  c --> b
  a --> f
  f --> a
  e --> G3
  G3 --> H2
  H2 --> c
`);
  });

  it('a node to its own subgraph, two and three levels up: over every fill around the node', () => {
    const { order } = checked('flowchart TB\n  subgraph G1\n    subgraph G2\n      subgraph G3\n        a\n      end\n    end\n  end\n  a --> G1\n  G2 --> a\n');
    const at = (k: string) => order.indexOf(k);
    for (const e of ['edge:a->G1', 'edge:G2->a']) {
      expect(at(e)).toBeGreaterThan(at('group:G3'));
      expect(at(e)).toBeLessThan(at('node:a'));
    }
  });

  it('a self-loop: on its node’s layer, under the node', () => {
    const { order } = checked('flowchart LR\n  subgraph G\n    a --> a\n  end\n  b\n');
    expect(order.indexOf('edge:a->a')).toBeGreaterThan(order.indexOf('group:G'));
    expect(order.indexOf('edge:a->a')).toBeLessThan(order.indexOf('node:a'));
  });

  it('the reported picture (fusion-services): Indexing → Monitoring is over Utility Services and Admin Service', () => {
    const { order } = checked(FUSION_CROSSING);
    const at = (k: string) => order.indexOf(k);
    for (const e of ['edge:index->mon', 'edge:query->mon']) {
      expect(at(e)).toBeGreaterThan(at('node:adminSvc'));
      expect(at(e)).toBeGreaterThan(at('group:util'));
      // still on the layer of Fusion Services: under its own API Gateway
      expect(at(e)).toBeLessThan(at('node:gw'));
    }
    // Utility Services' own edges stay inside it: over its fill, under its nodes
    expect(at('edge:ui->adminUi')).toBeGreaterThan(at('group:util'));
    expect(at('edge:ui->adminUi')).toBeLessThan(at('node:ui'));
  });

  it('hidden layers: what is left still follows the rule', () => {
    const src = 'flowchart LR\n  subgraph G1\n    a\n  end\n  subgraph G2\n    b\n  end\n  a --> b\n  b --> c\n  G1 --> c\n%%@ layer L1 {"name":"One","hidden":true}\n%%@ group G2 {"layer":"L1"}\n';
    const plain = renderProd(src);
    const { model, result } = renderProd(src, undefined, { opts: { hidden: hiddenByLayers(plain.model, plain.meta) } });
    expect(layerViolations(model, result.body)).toEqual([]);
    const order = orderOf(result.body);
    expect(order).not.toContain('node:b');
    expect(order).not.toContain('edge:a->b');
    expect(order).toContain('edge:G1->c');
  });
});

describe('state transitions are on the layer of their states', () => {
  it('between composites, into a composite, inside nested ones, from a composite to its own state, notes beside their state', () => {
    const { order } = checked(`stateDiagram-v2
  [*] --> A
  state A {
    [*] --> a1
    a1 --> a2 : go
    state Inner {
      i1 --> i2
    }
    a2 --> Inner
  }
  state B {
    b1 --> b2
    note right of b1 : a note
  }
  A --> B
  i2 --> b1 : jump
  B --> b2
  b2 --> [*]
  c --> c
`);
    const at = (k: string) => order.indexOf(k);
    const jump = order.find((k) => k.startsWith('edge:i2->b1'))!;
    expect(at(jump)).toBeGreaterThan(at('group:A'));
    expect(at(jump)).toBeGreaterThan(at('node:a1'));
    expect(at(jump)).toBeLessThan(at('node:b1'));
  });

  it('the examples', () => {
    for (const name of ['order-lifecycle.mmdx', 'traffic-light.mmdx']) checked(EXAMPLES.find((e) => e.name === name)!.src);
  });
});

describe('ER relationships are on the layer of their tables', () => {
  it('tables in nested groups, across groups, to a group', () => {
    const { order } = checked(`erDiagram
  subgraph Sales
    CUSTOMER
    ORDER
    CUSTOMER ||--o{ ORDER : places
    subgraph Billing
      PAYMENT
    end
  end
  subgraph Catalog
    PRODUCT
  end
  ORDER ||--|{ PAYMENT : "paid by"
  ORDER }o--o{ PRODUCT : lists
  PAYMENT ||--o| PAYMENT : refunds
  SUPPLIER ||--o{ PRODUCT : supplies
`);
    const at = (k: string) => order.indexOf(k);
    const lists = order.find((k) => k.startsWith('rel:') && k.includes('ORDER') && k.includes('PRODUCT'))!;
    expect(at(lists)).toBeGreaterThan(at('entity:PAYMENT'));
    expect(at(lists)).toBeGreaterThan(at('group:Catalog'));
    expect(at(lists)).toBeLessThan(at('entity:PRODUCT'));
  });

  it('the grouped example', () => {
    checked(EXAMPLES.find((e) => e.name === 'shop-domains-er.mmdx')!.src);
  });
});

describe('sequence messages and mindmap branches', () => {
  it('messages stay over the fills of boxes and blocks, in and out of them', () => {
    const { order } = checked(`sequenceDiagram
  box Front
    participant A
    participant B
  end
  box Back
    participant C
  end
  participant D
  loop every minute
    A->>C: across boxes
    critical inner
      C-->>A: back
      D->>D: self
    end
  end
  A->>B: inside a box
  B->>D: out of a box
`);
    const msgs = order.filter((k) => k.startsWith('message:'));
    const frames = order.filter((k) => k.startsWith('box:') || k.startsWith('block:'));
    expect(msgs.length).toBe(5);
    for (const m of msgs) for (const f of frames) expect(order.indexOf(m), `${m} over ${f}`).toBeGreaterThan(order.indexOf(f));
  });

  it('a mindmap’s branches are under the nodes they join', () => {
    for (const name of ['product-mindmap.mmdx', 'study-notes.mmdx']) checked(EXAMPLES.find((e) => e.name === name)!.src);
  });
});

describe('z-order moves: a connector follows its higher end', () => {
  const src = 'flowchart LR\n  subgraph G1\n    a\n    x\n  end\n  subgraph G2\n    b\n  end\n  a --> b\n';

  it('moving the later subgraph back puts the edge on the other subgraph’s layer', () => {
    const { model, order } = checked(src);
    expect(order.indexOf('edge:a->b')).toBeGreaterThan(order.indexOf('node:x'));
    const r = orderStep(src, model, { kind: 'group', id: 'G2' }, -1);
    expect(r && 'code' in r).toBe(true);
    const moved = checked((r as { code: string }).code).order;
    // G2 is drawn first now: the edge is in G1, over G2 and all it holds, under G1's nodes
    expect(moved.indexOf('group:G2')).toBeLessThan(moved.indexOf('group:G1'));
    expect(moved.indexOf('edge:a->b')).toBeGreaterThan(moved.indexOf('node:b'));
    expect(moved.indexOf('edge:a->b')).toBeGreaterThan(moved.indexOf('group:G1'));
    expect(moved.indexOf('edge:a->b')).toBeLessThan(moved.indexOf('node:a'));
  });

  it('bringing an end to the front or sending it to the back keeps its connectors on its layer', () => {
    const base = 'flowchart LR\n  subgraph G\n    a\n    b\n    c\n  end\n  a --> c\n  d --> b\n';
    let code = base;
    let model = renderProd(code).model;
    for (const [id, dir] of [['a', 1], ['a', 1], ['c', -1], ['c', -1], ['b', 1]] as const) {
      const r = orderStep(code, model, { kind: 'node', id }, dir);
      if (!r || 'reason' in r) continue;
      code = r.code;
      const c = checked(code);
      model = c.model;
      expect(c.order.indexOf('edge:a->c')).toBeLessThan(Math.min(c.order.indexOf('node:a'), c.order.indexOf('node:c')));
      expect(c.order.indexOf('edge:a->c')).toBeGreaterThan(c.order.indexOf('group:G'));
      // d is outside: its edge to b inside G is on the diagram's layer, over all of G
      expect(c.order.indexOf('edge:d->b')).toBeGreaterThan(Math.max(c.order.indexOf('node:a'), c.order.indexOf('node:b'), c.order.indexOf('node:c')));
    }
    expect(code).not.toBe(base);
  });
});

// ---- hit testing: the pointer hits what is drawn on top (the browser's elementFromPoint walks the paint order, the
// scene order); here the same walk over the scene with the drawn geometry: boxes and an edge's 12 px hit line
function samples(d: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const tok = d.match(/[MLCQ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let i = 0, cmd = '', cx = 0, cy = 0;
  const num = (): number => Number(tok[i++]);
  while (i < tok.length) {
    if (/^[MLCQ]$/i.test(tok[i]!)) cmd = tok[i++]!.toUpperCase();
    if (cmd === 'M' || cmd === 'L') {
      const x = num(), y = num();
      if (cmd === 'L') for (let t = 1; t <= 20; t++) out.push({ x: cx + ((x - cx) * t) / 20, y: cy + ((y - cy) * t) / 20 });
      else out.push({ x, y });
      [cx, cy] = [x, y];
    } else if (cmd === 'C') {
      const [x1, y1, x2, y2, x, y] = [num(), num(), num(), num(), num(), num()];
      for (let t = 1; t <= 40; t++) {
        const s = t / 40, u = 1 - s;
        out.push({ x: u * u * u * cx + 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s * x, y: u * u * u * cy + 3 * u * u * s * y1 + 3 * u * s * s * y2 + s * s * s * y });
      }
      [cx, cy] = [x, y];
    } else if (cmd === 'Q') {
      const [x1, y1, x, y] = [num(), num(), num(), num()];
      for (let t = 1; t <= 30; t++) {
        const s = t / 30, u = 1 - s;
        out.push({ x: u * u * cx + 2 * u * s * x1 + s * s * x, y: u * u * cy + 2 * u * s * y1 + s * s * y });
      }
      [cx, cy] = [x, y];
    } else i++;
  }
  return out;
}

type Box = { x: number; y: number; w: number; h: number };
const inBox = (b: Box, p: { x: number; y: number }): boolean => Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2;

/** The item the pointer hits at `p`: the last drawn one under it. */
function hitAt(result: RenderResult, p: { x: number; y: number }): string | null {
  const g = result.geom as unknown as { nodes: Map<string, Box>; groups: Map<string, Box>; edges: Map<string, { d: string }> };
  for (let i = result.body.length - 1; i >= 0; i--) {
    const n = result.body[i]!;
    if (n.t !== 'g' || !n.item || n.key !== K(n.item)) continue;
    const { kind, id } = n.item;
    if (kind === 'node' && g.nodes.get(id) && inBox(g.nodes.get(id)!, p)) return K(n.item);
    if (kind === 'group' && g.groups.get(id) && inBox(g.groups.get(id)!, p)) return K(n.item);
    if (kind === 'edge' && g.edges.get(id) && samples(g.edges.get(id)!.d).some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 6)) return K(n.item);
  }
  return null;
}

describe('hit testing follows the drawing', () => {
  it('the reported picture: where Indexing → Monitoring crosses Admin Service the line is hit, elsewhere the node', () => {
    const { result } = renderProd(FUSION_CROSSING);
    const g = result.geom as unknown as { nodes: Map<string, Box>; edges: Map<string, { d: string }> };
    const node = g.nodes.get('adminSvc')!;
    const on = samples(g.edges.get('index->mon')!.d).filter((q) => inBox({ ...node, w: node.w - 16, h: node.h - 16 }, q));
    expect(on.length).toBeGreaterThan(0);
    for (const q of on) expect(hitAt(result, q)).toBe('edge:index->mon');
    // a point of the node away from the line
    const far = [{ x: node.x - node.w / 2 + 4, y: node.y }, { x: node.x + node.w / 2 - 4, y: node.y }, { x: node.x, y: node.y + node.h / 2 - 3 }]
      .find((q) => !samples(g.edges.get('index->mon')!.d).some((s) => Math.hypot(s.x - q.x, s.y - q.y) <= 8))!;
    expect(hitAt(result, far)).toBe('node:adminSvc');
  });

  it('a node drawn over a line wins its own clicks; a line over a container wins over the container', () => {
    // b sits on the line between a and c (hand-placed): the line is under b, b is hit; G2's line to c is hit over G1
    const src = `flowchart LR
  subgraph G1
    a
    b
  end
  c
  subgraph G2
    e
  end
  a --> c
  e --> c
%%@ node a {"x":100,"y":100,"w":60,"h":40}
%%@ node b {"x":300,"y":100,"w":60,"h":40}
%%@ node c {"x":600,"y":100,"w":60,"h":40}
%%@ node e {"x":300,"y":300,"w":60,"h":40}
`;
    const { model, result } = renderProd(src);
    expect(layerViolations(model, result.body)).toEqual([]);
    // the diagram's edge a→c passes over G1's b (a's subgraph is a unit under the diagram's edges)
    expect(hitAt(result, { x: 300, y: 100 })).toBe('edge:a->c');
    expect(hitAt(result, { x: 300, y: 115 })).toBe('node:b');
    // the frame of G1 does not hide the line on it
    const d = (result.geom as unknown as { edges: Map<string, { d: string }> }).edges.get('a->c')!.d;
    const onFrame = samples(d).find((q) => q.x > 140 && q.x < 260)!;
    expect(hitAt(result, onFrame)).toBe('edge:a->c');
  });
});

describe('the diff’s pictures', () => {
  it('before, after and merged all follow the rule', () => {
    const before = 'flowchart LR\n  subgraph G1\n    a\n    x\n  end\n  subgraph G2\n    b\n  end\n  a --> b\n  G1 --> G2\n  x --> y\n';
    const after = 'flowchart LR\n  subgraph G1\n    a\n  end\n  subgraph G2\n    b\n    subgraph G3\n      z\n    end\n  end\n  a --> b\n  a --> z\n  G1 --> G2\n  y --> z\n';
    const d = renderDiff(before, after, createContext());
    for (const r of [d.before, d.after, d.merged!]) expect(layerViolations(r.model, r.result.body)).toEqual([]);
    expect(pos(d.merged!.result.body, 'edge:a->z')).toBeGreaterThan(pos(d.merged!.result.body, 'node:a'));
  });

  it('a state and an ER diff', () => {
    const pairs: [string, string][] = [
      ['stateDiagram-v2\n  state A {\n    a1 --> a2\n  }\n  state B {\n    b1\n  }\n  a2 --> b1\n', 'stateDiagram-v2\n  state A {\n    a1 --> a2\n  }\n  state B {\n    b1\n    b2\n  }\n  a2 --> b2\n  A --> B\n'],
      ['erDiagram\n  subgraph S\n    A\n  end\n  subgraph T\n    B\n  end\n  A ||--o{ B : has\n', 'erDiagram\n  subgraph S\n    A\n    C\n  end\n  subgraph T\n    B\n  end\n  A ||--o{ B : has\n  C ||--o{ B : x\n'],
    ];
    for (const [b, a] of pairs) {
      const d = renderDiff(b, a, createContext());
      for (const r of [d.before, d.after, d.merged!]) expect(layerViolations(r.model, r.result.body)).toEqual([]);
    }
  });
});

// ---- the property: every example, and random documents (nested subgraphs, edges anywhere, to subgraphs and to
// ancestors), never draw a connector under a container of its ends, inside an unrelated container or off its layer
function nestedFlowchart(seed: number): string {
  const r = rng(seed);
  const nodes: string[] = [], groups: string[] = [];
  const lines = [['flowchart TB', 'flowchart LR'][seed % 2]!];
  const block = (depth: number, ind: string): void => {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      if (depth < 5 && r() < 0.45) {
        const g = `G${groups.length}`;
        groups.push(g);
        lines.push(`${ind}subgraph ${g}`);
        block(depth + 1, ind + '  ');
        lines.push(`${ind}end`);
      } else {
        const id = `n${nodes.length}`;
        nodes.push(id);
        lines.push(`${ind}${id}`);
      }
    }
  };
  block(0, '  ');
  const any = (): string => (groups.length && r() < 0.25 ? groups[Math.floor(r() * groups.length)]! : nodes[Math.floor(r() * nodes.length)]!);
  const m = 2 + Math.floor(r() * 8);
  for (let i = 0; i < m; i++) lines.push(`  ${any()} ${r() < 0.3 ? `-->|e${i}|` : '-->'} ${r() < 0.1 ? nodes[0] : any()}`);
  return lines.join('\n') + '\n';
}

describe('the property: no connector under a container of its ends, inside an unrelated container or off its layer', () => {
  it('every example', () => {
    for (const ex of EXAMPLES) {
      const { model, result } = renderProd(ex.src);
      expect(layerViolations(model, result.body), ex.name).toEqual([]);
    }
  });

  it('random nested-subgraph flowcharts', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const src = nestedFlowchart(seed);
      const { model, result } = renderProd(src);
      expect(layerViolations(model, result.body), src).toEqual([]);
    }
  });

  it('random flowcharts, state diagrams, ER and sequence diagrams', () => {
    for (let seed = 1; seed <= 40; seed++)
      for (const src of [randomFlowchart(seed), randomState(seed), randomEr(seed), randomSequence(seed)]) {
        const { model, result } = renderProd(src);
        expect(layerViolations(model, result.body), src).toEqual([]);
      }
  });
});

describe('stackScene', () => {
  const G = (kind: 'group' | 'node' | 'edge', id: string, part?: string): SceneNode => itemGroup(kind, id, kind, [], {}, part);
  const keys = (b: readonly SceneNode[]): string[] => b.map((n) => (n as { key: string }).key);
  const body = [G('group', 'A'), G('group', 'B'), G('edge', 'a->b'), G('node', 'a'), G('node', 'b'), G('node', 'c'), G('edge', 'a->b', 'label')];

  it('without containers the renderer’s order stands', () => {
    expect(keys(stackScene(body, { parents: [], connectors: [{ ref: { kind: 'edge', id: 'a->b' }, from: { kind: 'node', id: 'a' }, to: { kind: 'node', id: 'b' } }] }))).toEqual(keys(body));
  });

  it('units in their frames’ places, the edge with its label on the later end’s layer', () => {
    const s = stackScene(body, {
      parents: [[{ kind: 'node', id: 'a' }, { kind: 'group', id: 'A' }], [{ kind: 'node', id: 'b' }, { kind: 'group', id: 'B' }]],
      connectors: [{ ref: { kind: 'edge', id: 'a->b' }, from: { kind: 'node', id: 'a' }, to: { kind: 'node', id: 'b' } }],
    });
    expect(keys(s)).toEqual(['group:A', 'node:a', 'group:B', 'edge:a->b', 'node:b', 'label:edge:a->b', 'node:c']);
  });

  it('a containment cycle (never parsed, never trusted) leaves the renderer’s order', () => {
    const s = stackScene(body, { parents: [[{ kind: 'group', id: 'A' }, { kind: 'group', id: 'B' }], [{ kind: 'group', id: 'B' }, { kind: 'group', id: 'A' }]], connectors: [] });
    expect(keys(s)).toEqual(keys(body));
  });
});
