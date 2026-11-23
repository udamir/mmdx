// Source transforms for diff views: draw both versions without the facets a reviewer chose to ignore, so the
// pictures differ only where the remaining changes are.
import { joinSource, splitSource } from '../meta/index.js';
import { classOf, keysOf } from '../meta/keys.js';
import { COLLECTIONS, type DiagramMeta, type ItemMeta } from '../meta/types.js';
import { own, setOwn } from '../own.js';
import type { BoxGeom } from '../render/types.js';
import { stripMermaidStyles } from '../strip-styles.js';

// from the one key table (meta/keys.ts): what a picture is laid out with, and what "without style" keeps (everything
// but look — pictures, folds, links and keys the table does not know stay)
const LAYOUT_KEYS = keysOf('layout');
const PAGE_LAYOUT_KEYS = keysOf('layout', 'canvas');
const keepWithoutStyle = (k: string): boolean => classOf(k) !== 'look';

/**
 * The source without styling: no Mermaid classes or style statements, no presets, colours or fonts in the
 * metadata, no theme. Positions and sizes stay, so the layout does not move.
 */
export function withoutStyle(source: string): string {
  const { doc } = splitSource(source);
  const code = stripMermaidStyles(doc.code);
  const meta: DiagramMeta = { canvas: {}, styles: {} };
  const { routing } = doc.meta.canvas;
  if (routing !== undefined) meta.canvas.routing = routing;
  for (const coll of COLLECTIONS) {
    const src = doc.meta[coll] as Record<string, ItemMeta> | undefined;
    if (!src || coll === 'layers') continue;
    const out: Record<string, ItemMeta> = {};
    for (const [id, m] of Object.entries(src)) setOwn(out, id, Object.fromEntries(Object.entries(m).filter(([k]) => keepWithoutStyle(k))));
    (meta as unknown as Record<string, unknown>)[coll] = out;
  }
  return joinSource({ code, meta });
}

/**
 * `before` drawn with the layout of `after` for every item both have (same id), so a side-by-side or swipe view
 * shows no movement — only what was added, removed or restyled. Items only in `before` keep their own place.
 */
export function withLayoutOf(before: string, after: string): string {
  const a = splitSource(before).doc, b = splitSource(after).doc;
  const meta: DiagramMeta = { ...a.meta, canvas: { ...a.meta.canvas } };
  const canvas = meta.canvas as Record<string, unknown>;
  for (const k of PAGE_LAYOUT_KEYS) {
    if (b.meta.canvas[k] !== undefined) canvas[k] = b.meta.canvas[k];
    else delete canvas[k];
  }
  for (const coll of COLLECTIONS) {
    if (coll === 'layers') continue;
    const A = (a.meta[coll] ?? {}) as Record<string, ItemMeta>, B = (b.meta[coll] ?? {}) as Record<string, ItemMeta>;
    const out: Record<string, ItemMeta> = {};
    for (const [id, m] of Object.entries(A)) {
      const next: Record<string, unknown> = { ...m };
      const from = own(B, id);
      if (from) {
        for (const k of LAYOUT_KEYS) delete next[k];
        for (const k of LAYOUT_KEYS) if (from[k] !== undefined) next[k] = from[k];
      }
      setOwn(out, id, next);
    }
    // items placed only in `after` that also exist (unplaced) in `before`
    for (const [id, m] of Object.entries(B)) {
      if (own(out, id)) continue;
      const pos = Object.fromEntries(LAYOUT_KEYS.filter((k) => m[k] !== undefined).map((k) => [k, m[k]]));
      if (Object.keys(pos).length) setOwn(out, id, pos);
    }
    (meta as unknown as Record<string, unknown>)[coll] = out;
  }
  return joinSource({ code: a.code, meta });
}

/** A box an item is pinned to (`withPlaces`): a node or table at its centre, a group as a fixed frame. */
export interface Place {
  coll: 'nodes' | 'entities' | 'groups';
  id: string;
  box: Pick<BoxGeom, 'x' | 'y' | 'w' | 'h'>;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * The source with its items placed by hand where `places` says: a node or a table at the box's centre (`x` / `y`), a
 * group as a frame of the box (`x` / `y` / `w` / `h`), so nothing is laid out again. What the layout-off diff draws
 * both versions with: each item where a render of a version put it, whatever moved around it.
 */
export function withPlaces(source: string, places: Iterable<Place>): string {
  const { doc } = splitSource(source);
  const meta: DiagramMeta = { ...doc.meta };
  const copied = new Set<string>();
  for (const p of places) {
    if (![p.box.x, p.box.y, p.box.w, p.box.h].every(Number.isFinite)) continue;
    const m = meta as unknown as Record<string, Record<string, ItemMeta> | undefined>;
    if (!copied.has(p.coll)) {
      copied.add(p.coll);
      const out: Record<string, ItemMeta> = {};
      for (const [id, v] of Object.entries(m[p.coll] ?? {})) setOwn(out, id, { ...v });
      m[p.coll] = out;
    }
    const c = m[p.coll]!;
    const next: Record<string, unknown> = { ...own(c, p.id) };
    if (p.coll === 'groups') Object.assign(next, { x: r1(p.box.x - p.box.w / 2), y: r1(p.box.y - p.box.h / 2), w: r1(p.box.w), h: r1(p.box.h) });
    else Object.assign(next, { x: r1(p.box.x), y: r1(p.box.y) });
    setOwn(c, p.id, next as ItemMeta);
  }
  return joinSource({ code: doc.code, meta });
}
