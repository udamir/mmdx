// Stacking (connector layers): the drawing order of a diagram whose containers hold items, built from the order a
// renderer draws its items in (containers, connectors, items, labels) and the diagram's containment.
//
// A container (a subgraph, a composite state, an ER group) is drawn as one unit with everything inside it, in its
// frame's place: its frame, the units of the containers in it, the connectors of its layer, its own items, then those
// connectors' labels (the renderer's own order within the layer). A connector is on the layer of its higher end — the
// end drawn later — so it is above the fill of every container holding either end, above the containers of that
// layer with all they hold, and under that layer's own items, as a line always was under the items it joins; its
// label and arrowheads go with it. A diagram without containers keeps the renderer's order as it is.
//
// The pointer hits what is drawn on top (the browser's hit test walks this order), so a visible line is hit where it
// is drawn over an item and an item drawn over a line wins its own clicks.
import type { ConnectorEnds, Stacking } from '../kind/types.js';
import type { SceneNode } from '../scene/types.js';
import type { ItemRef } from '../types.js';

export type { Stacking };

const keyOf = (r: ItemRef): string => `${r.kind}:${r.id}`;

/**
 * The body in stacking order: each container's unit in its frame's place, each connector (its line, label and other
 * parts) on the layer of its higher end. Within a layer the renderer's order stands. Pure; linear apart from sorting
 * the layers. Containment it cannot draw (a cycle) leaves the renderer's order.
 */
export function stackScene(body: readonly SceneNode[], s: Stacking): SceneNode[] {
  const parent = new Map<string, string>();
  for (const [c, p] of s.parents) parent.set(keyOf(c), keyOf(p));
  const ends = new Map<string, ConnectorEnds>();
  for (const c of s.connectors) ends.set(keyOf(c.ref), c);
  const itemOf = (n: SceneNode): string | null => (n.t === 'g' && n.item ? keyOf(n.item) : null);
  // a container's frame: its own group (key = the item key)
  const frame = new Map<string, number>();
  body.forEach((n, i) => {
    const k = itemOf(n);
    if (k && n.key === k && !frame.has(k)) frame.set(k, i);
  });
  /** The nearest drawn container holding `k` (a hidden or empty one gives its contents to its own holder); null: the diagram. */
  const holderOf = (k: string): string | null => {
    const seen = new Set<string>();
    for (let p = parent.get(k); p !== undefined && !seen.has(p); p = parent.get(p)) {
      if (frame.has(p)) return p;
      seen.add(p);
    }
    return null;
  };
  // each layer's indices; the order walks them from the diagram's, a container's layer right after its frame
  const layers = new Map<string | null, number[]>();
  const into = (h: string | null, i: number): void => void (layers.get(h) ?? layers.set(h, []).get(h)!).push(i);
  const walk = (): number[] => {
    const out: number[] = [];
    // iterative: the nesting depth is user input
    const stack = [{ list: layers.get(null) ?? [], at: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const i = top.list[top.at++];
      if (i === undefined) stack.pop();
      else {
        out.push(i);
        const k = itemOf(body[i]!);
        if (k && frame.get(k) === i && layers.has(k)) stack.push({ list: layers.get(k)!, at: 0 });
      }
    }
    return out;
  };
  const later: number[] = [];
  body.forEach((n, i) => {
    const k = itemOf(n);
    if (k && ends.has(k)) later.push(i);
    else into(k && holderOf(k), i);
  });
  // where each item is drawn without the connectors: a connector's higher end is the one drawn later; an end not
  // drawn (an empty subgraph) counts as the nearest drawn container holding it
  const at = new Map<string, number>();
  walk().forEach((i, j) => {
    const k = itemOf(body[i]!)!;
    if (k && (!at.has(k) || body[i]!.key === k)) at.set(k, j);
  });
  const drawnEnd = (r: ItemRef): string | null => (at.has(keyOf(r)) ? keyOf(r) : holderOf(keyOf(r)));
  for (const i of later) {
    const c = ends.get(itemOf(body[i]!)!)!;
    const a = drawnEnd(c.from), b = drawnEnd(c.to);
    const high = a === null || (b !== null && at.get(b)! > at.get(a)!) ? b : a;
    into(high && holderOf(high), i);
  }
  for (const l of layers.values()) l.sort((x, y) => x - y);
  const order = walk();
  return order.length === body.length ? order.map((i) => body[i]!) : body.slice();
}
