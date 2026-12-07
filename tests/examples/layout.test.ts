// The shipped examples (and every version of their histories) are laid out tidily, read from the render's geometry and
// scene (the static text measurer: sizes are the stored ones or close to the browser's): no two items on top of each
// other, subgraphs (composites, ER subgraphs, sequence blocks) that hold their items and do not overlap their
// siblings, connectors that do not run through items they do not join, edge labels clear of items and of each other,
// and one text scale — the largest label at most 1.35 × the smallest (the diagram title, the sequence block tags and
// the mindmap's +N badges are captions, left out; so are the sequence participants whose names the file sets to a size
// of their own: headings).
import { describe, expect, it } from 'vitest';
import { splitSource } from '../../src/core/meta/index.js';
import { parse } from '../../src/core/parse/index.js';
import { ALL_VIEW_KINDS } from '../../src/core/kinds/all.js';
import type { DiagramModel } from '../../src/core/model.js';
import type { RenderResult } from '../../src/core/render/types.js';
import type { SceneNode } from '../../src/core/scene/types.js';
import { renderProd } from '../core/render/helpers.js';
import { exampleFiles, exampleHistories } from './sources.js';

type Box = { x: number; y: number; w: number; h: number };
type Pt = [number, number];

const overlap = (a: Box, b: Box): number => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 1 && h > 1 ? w * h : 0;
};
const inside = (o: Box, i: Box, tol = 1): boolean => i.x >= o.x - tol && i.y >= o.y - tol && i.x + i.w <= o.x + o.w + tol && i.y + i.h <= o.y + o.h + tol;
const shrink = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(0, b.w - 2 * d), h: Math.max(0, b.h - 2 * d) });
const within = (b: Box, [x, y]: Pt): boolean => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
/** A centre box (the geometry's nodes) as a top-left one. */
const tl = (b: Box): Box => ({ x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h });

/** Points along a connector's path (absolute M, L, C and Q, the commands the renderers write). */
function sample(d: string): Pt[] {
  const out: Pt[] = [];
  let cur: Pt = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([MLCQ])([^MLCQ]*)/g)) {
    const v = args!.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)?.map(Number) ?? [];
    const step = cmd === 'C' ? 6 : cmd === 'Q' ? 4 : 2;
    for (let i = 0; i + step <= v.length; i += step) {
      const p = v.slice(i, i + step);
      const end: Pt = [p[step - 2]!, p[step - 1]!];
      if (cmd === 'M') out.push(end);
      else
        for (let k = 1; k <= 24; k++) {
          const t = k / 24, u = 1 - t;
          if (cmd === 'L') out.push([cur[0] + (end[0] - cur[0]) * t, cur[1] + (end[1] - cur[1]) * t]);
          else if (cmd === 'Q') out.push([u * u * cur[0] + 2 * u * t * p[0]! + t * t * end[0], u * u * cur[1] + 2 * u * t * p[1]! + t * t * end[1]]);
          else out.push([u ** 3 * cur[0] + 3 * u * u * t * p[0]! + 3 * u * t * t * p[2]! + t ** 3 * end[0], u ** 3 * cur[1] + 3 * u * u * t * p[1]! + 3 * u * t * t * p[3]! + t ** 3 * end[1]]);
        }
      cur = end;
    }
  }
  return out;
}

interface Layout {
  /** Leaf items (nodes, tables, states, notes), top-left boxes, by item key. */
  items: Map<string, Box>;
  /** Containers (subgraphs, composites, ER subgraphs). */
  groups: Map<string, Box>;
  /** Connectors: their path samples, label box and ends. */
  lines: Map<string, { pts: Pt[]; label: Box | null; ends: string[] }>;
  parent: Map<string, string>;
}

function layoutOf(model: DiagramModel, result: RenderResult): Layout {
  const g = result.geom as unknown as Record<string, unknown> & { type: string };
  const items = new Map<string, Box>(), groups = new Map<string, Box>();
  const put = (into: Map<string, Box>, kind: string, m: unknown): void => {
    for (const [id, b] of (m as Map<string, Box & { hidden?: boolean }> | undefined) ?? []) if (!b.hidden) into.set(`${kind}:${id}`, tl(b));
  };
  put(items, g.type === 'er' ? 'entity' : 'node', g.type === 'er' ? g['entities'] : g['nodes']);
  put(items, 'note', g.type === 'state' || g.type === 'sequence' ? g['notes'] : undefined);
  put(groups, 'group', g['groups']);
  // a sequence diagram's blocks (loop, opt, alt…) hold their notes and the blocks in them
  put(groups, 'block', g.type === 'sequence' ? g['blocks'] : undefined);
  const kind = model.type ? ALL_VIEW_KINDS[model.type] : undefined;
  const m = model as never;
  const parent = new Map<string, string>();
  for (const [c, p] of kind?.parents(m) ?? []) parent.set(`${c.kind}:${c.id}`, `${p.kind}:${p.id}`);
  const ends = new Map<string, string[]>();
  for (const c of kind?.stacking?.(m).connectors ?? []) ends.set(`${c.ref.kind}:${c.ref.id}`, [`${c.from.kind}:${c.from.id}`, `${c.to.kind}:${c.to.id}`]);
  const lines = new Map<string, { pts: Pt[]; label: Box | null; ends: string[] }>();
  const edges = (g.type === 'er' ? g['rels'] : g['edges']) as Map<string, { d: string; label: Box | null }> | undefined;
  for (const [id, e] of edges ?? []) {
    const key = `${g.type === 'er' ? 'rel' : 'edge'}:${id}`;
    lines.set(key, { pts: sample(e.d), label: e.label ? tl(e.label) : null, ends: ends.get(key) ?? [] });
  }
  return { items, groups, lines, parent };
}

const ancestors = (L: Layout, k: string): string[] => {
  const out: string[] = [];
  for (let p = L.parent.get(k); p && !out.includes(p); p = L.parent.get(p)) out.push(p);
  return out;
};

/** What is wrong with the layout, one line per problem. */
function problems(src: string): string[] {
  const { doc } = splitSource(src);
  const model = parse(doc.code);
  const { result } = renderProd(src);
  const L = layoutOf(model, result);
  const out: string[] = [];
  const items = [...L.items], groups = [...L.groups];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) if (overlap(items[i]![1], items[j]![1])) out.push(`${items[i]![0]} overlaps ${items[j]![0]}`);
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const [a, A] = groups[i]!, [b, B] = groups[j]!;
      if (!ancestors(L, a).includes(b) && !ancestors(L, b).includes(a) && overlap(A, B)) out.push(`${a} overlaps ${b}`);
    }
  for (const [k, b] of [...items, ...groups]) {
    const p = L.parent.get(k);
    if (p && L.groups.has(p) && !inside(L.groups.get(p)!, b)) out.push(`${k} sticks out of ${p}`);
    for (const [gk, G] of groups) if (gk !== k && !ancestors(L, k).includes(gk) && !ancestors(L, gk).includes(k) && L.items.has(k) && overlap(shrink(b, 1), G)) out.push(`${k} lies on ${gk}`);
  }
  for (const [ek, e] of L.lines) {
    for (const [k, b] of items) if (!e.ends.includes(k) && e.pts.some((p) => within(shrink(b, 3), p))) out.push(`${ek} runs through ${k}`);
    if (!e.label) continue;
    for (const [k, b] of items) if (overlap(shrink(e.label, 1), b) > 4) out.push(`the label of ${ek} lies on ${k}`);
    for (const [fk, f] of L.lines) if (fk > ek && f.label && overlap(shrink(e.label, 1), shrink(f.label, 1)) > 4) out.push(`the labels of ${ek} and ${fk} overlap`);
  }
  return out;
}

/** The font sizes of the items' labels (captions left out: block tags, +N badges; and headings: sequence participants sized in the file). */
function textSizes(src: string): number[] {
  const { result } = renderProd(src);
  const sized = Object.entries(splitSource(src).doc.meta.participants ?? {}).filter(([, m]) => m.fontSize !== undefined).map(([id]) => id);
  const heading = (g: SceneNode): boolean => g.t === 'g' && g.item?.kind === 'participant' && sized.includes(g.item.id);
  const out: number[] = [];
  const walk = (nodes: readonly SceneNode[], inItem: boolean, caption: boolean): void => {
    for (const n of nodes) {
      if (n.t === 'g' || n.t === 'a') {
        const cls = n.t === 'g' ? String(n.attrs['class'] ?? '') : '';
        walk(n.children, inItem || (n.t === 'g' && !!n.item), caption || heading(n) || /\b(mm-fold|look-solid)\b/.test(cls));
      } else if (n.t === 'text' && inItem && !caption && n.lines.some((l) => l.text.trim())) out.push(Number(n.attrs['font-size']));
    }
  };
  walk(result.body, false, false);
  return out.filter((s) => s > 0);
}

describe('examples are laid out tidily', () => {
  const samples = [...exampleFiles(), ...exampleHistories()];
  it.each(samples.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    expect(problems(s.source)).toEqual([]);
    const sizes = textSizes(s.source);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThanOrEqual(1.35);
  });
});
