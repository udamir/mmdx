// The style's look over a rendered scene (design 006): hand-drawn lines and fill styles, painted after the kinds have
// laid out and drawn their items, so geometry, hit testing, ports and the diff are the crisp layout's. Generic: it
// reads only the scene (item groups, shapes) and the diagram's metadata, never a diagram type.
//
//   hand-drawn   each visible shape of an item becomes a jittered outline drawn twice (seeded by the item and the
//                shape's place in it: the same picture on every render, in the diff and in exports)
//   fill style   hachure / cross-hatch / dots / zigzag: a fill pattern in the fill's colour (the outline's, faint, on a
//                fill the colour of the page); none: no fill; labels on a patterned fill get a halo
//   labels       stand on the page once their fill is a pattern or gone: a label drawn for a strong fill (light text on a
//                dark fill) that does not stand out on the page takes the fill's colour (else the outline's, else the
//                ink), and that fill hatches faint, so the label reads against the page, the halo and the hatching
//
// A group whose class has the `look-solid` token (a badge drawn over the item) is left as it is.
import { KIND_TO_COLL, type DiagramMeta } from '../meta/types.js';
import { def, el, g } from '../scene/build.js';
import type { SceneNode, SceneShape, SceneText, SvgAttrs } from '../scene/types.js';
import type { FillStyle } from '../style.js';
import type { ItemRef } from '../types.js';

export interface LookEnv {
  /** 0 (crisp) to 100. */
  handDrawn: number;
  /** The style's default fill style. */
  fillStyle: FillStyle;
  meta: DiagramMeta;
  /** The page colour (labels' halo; a fill of this colour hatches in the outline's colour). */
  paper: string;
  /** Prefix of the pattern ids (the render's `idPrefix`). */
  idPrefix: string;
  /** The theme's text colour: a label that stands out neither in its fill's nor in its outline's colour takes it. */
  ink?: string;
}

/** WCAG AA for text: what a label needs against the page once its fill no longer sits behind it. */
const AA = 4.5;

/** The CSS colour names diagrams most often use (classDef / style values keep the author's spelling), as #rrggbb. */
const NAMED: Readonly<Record<string, string>> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500',
  purple: '#800080', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', aqua: '#00ffff',
  cyan: '#00ffff', lime: '#00ff00', maroon: '#800000', olive: '#808000', fuchsia: '#ff00ff', magenta: '#ff00ff', pink: '#ffc0cb',
  gold: '#ffd700', brown: '#a52a2a', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9',
};

/** A colour name or `rgb()` / `rgba()` as #rrggbb; anything else as it is. */
const toHex = (c: unknown): unknown => {
  if (typeof c !== 'string') return c;
  const v = c.trim().toLowerCase();
  if (NAMED[v]) return NAMED[v];
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
  return m ? '#' + [m[1], m[2], m[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, '0')).join('') : v;
};

/** Whether `c` is a colour this module can judge (#hex, a known name or rgb()). */
const judgeable = (c: unknown): c is string => typeof c === 'string' && /^#([\da-f]{3}){1,2}$/i.test(String(toHex(c)));

/** WCAG relative luminance of a #rrggbb / #rgb colour (or a known name, rgb()); NaN for anything else. */
const lum = (c0: unknown): number => {
  const c = toHex(c0);
  const h = typeof c === 'string' && /^#([\da-f]{3}){1,2}$/i.test(c) ? (c.length < 5 ? c.replace(/\w/g, '$&$&') : c) : '';
  return [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
    const x = parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return s + k * (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  }, 0);
};

/** WCAG contrast of two colours; 21 (nothing to judge) when either is not a #hex colour, a known name or rgb(). */
export function contrast(a: unknown, b: unknown): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) || 21;
}
const ratio = contrast;

const FILLS: ReadonlySet<string> = new Set(['solid', 'hachure', 'cross-hatch', 'dots', 'zigzag', 'none']);
const isPaint = (v: unknown): v is string => typeof v === 'string' && !!v && !/^(none|transparent)$/i.test(v) && !v.startsWith('url(');

/** The fill style of an item: its own, its preset's, the diagram's base style's, else the style's. */
function fillStyleOf(env: LookEnv, ref: ItemRef): FillStyle {
  const coll = (KIND_TO_COLL as Partial<Record<string, keyof DiagramMeta>>)[ref.kind];
  const own = coll ? ((env.meta[coll] as Record<string, Record<string, unknown>> | undefined)?.[ref.id] ?? {}) : {};
  const styles = env.meta.styles[ref.kind];
  // (the preset's entry read here: render/common.ts is the renderers' kit, not loaded by the page and look passes)
  const name = own['preset'];
  const preset = typeof name === 'string' && name !== '_base' && styles && Object.hasOwn(styles, name) ? (styles[name] as Record<string, unknown>) : undefined;
  const base = styles?.['_base'] as Record<string, unknown> | undefined;
  for (const v of [own['fillStyle'], preset?.['fillStyle'], base?.['fillStyle']]) if (typeof v === 'string' && FILLS.has(v)) return v as FillStyle;
  return env.fillStyle;
}

// ---- seeded noise -------------------------------------------------------------------------------------------------

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32: a small, fast, seeded generator in [0, 1). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- outlines as points -------------------------------------------------------------------------------------------

type Pt = [number, number];
interface Outline {
  pts: Pt[];
  closed: boolean;
}

const n = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

/** The points of a path's `d` (lines, curves and arcs flattened); null when it cannot be read. */
function pathPoints(d: string): Outline[] | null {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  if (!toks) return null;
  const out: Outline[] = [];
  let cur: Outline | null = null;
  let x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0, lcx = 0, lcy = 0;
  const num = (): number => {
    const v = Number(toks[i++]);
    if (!Number.isFinite(v)) throw new Error('path');
    return v;
  };
  const push = (p: Pt): void => {
    cur ??= { pts: [[x, y]], closed: false };
    cur.pts.push(p);
  };
  const curve = (pts: (t: number) => Pt, steps: number): void => {
    for (let k = 1; k <= steps; k++) push(pts(k / steps));
  };
  try {
    while (i < toks.length) {
      if (/[a-zA-Z]/.test(toks[i]!)) cmd = toks[i++]!;
      const rel = cmd === cmd.toLowerCase(), c = cmd.toUpperCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (c === 'M') {
        if (cur) out.push(cur);
        x = num() + ox;
        y = num() + oy;
        sx = x;
        sy = y;
        cur = { pts: [[x, y]], closed: false };
        cmd = rel ? 'l' : 'L';
      } else if (c === 'L' || c === 'T') {
        const nx = num() + ox, ny = num() + oy;
        push([nx, ny]);
        x = nx;
        y = ny;
      } else if (c === 'H') {
        x = num() + ox;
        push([x, y]);
      } else if (c === 'V') {
        y = num() + oy;
        push([x, y]);
      } else if (c === 'C' || c === 'S' || c === 'Q') {
        const x0 = x, y0 = y;
        let x1: number, y1: number;
        if (c === 'S') {
          x1 = 2 * x - lcx;
          y1 = 2 * y - lcy;
        } else {
          x1 = num() + ox;
          y1 = num() + oy;
        }
        const x2 = c === 'Q' ? x1 : num() + ox, y2 = c === 'Q' ? y1 : num() + oy;
        const x3 = num() + ox, y3 = num() + oy;
        curve((t) => {
          const u = 1 - t;
          return c === 'Q'
            ? [u * u * x0 + 2 * u * t * x1 + t * t * x3, u * u * y0 + 2 * u * t * y1 + t * t * y3]
            : [u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3];
        }, 12);
        lcx = x2;
        lcy = y2;
        x = x3;
        y = y3;
        continue;
      } else if (c === 'A') {
        const rx0 = Math.abs(num()), ry0 = Math.abs(num()), rot = (num() * Math.PI) / 180, large = num(), sweep = num();
        const nx = num() + ox, ny = num() + oy;
        arc(x, y, rx0, ry0, rot, !!large, !!sweep, nx, ny).forEach((p) => push(p));
        x = nx;
        y = ny;
      } else if (c === 'Z') {
        if (cur) {
          cur.closed = true;
          out.push(cur);
          cur = null;
        }
        x = sx;
        y = sy;
      } else return null;
      lcx = x;
      lcy = y;
    }
  } catch {
    return null;
  }
  if (cur) out.push(cur);
  return out;
}

/** An SVG arc (endpoint form) as points. */
function arc(x1: number, y1: number, rx: number, ry: number, phi: number, large: boolean, sweep: boolean, x2: number, y2: number): Pt[] {
  if (!rx || !ry) return [[x2, y2]];
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  else if (sweep && dt < 0) dt += 2 * Math.PI;
  const steps = Math.max(4, Math.ceil((Math.abs(dt) / Math.PI) * 12));
  const out: Pt[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = t1 + (dt * s) / steps;
    out.push([cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
  }
  return out;
}

/** A shape's outlines as points; null for a shape this pass leaves as it is. */
function outlines(s: SceneShape): Outline[] | null {
  const a = s.attrs;
  switch (s.t) {
    case 'rect': {
      const x = n(a['x']), y = n(a['y']), w = n(a['width']), h = n(a['height']);
      const r = Math.min(n(a['rx'] ?? a['ry']), w / 2, h / 2);
      if (w <= 0 || h <= 0) return null;
      if (!r) return [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }];
      return pathPoints(`M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`);
    }
    case 'circle':
    case 'ellipse': {
      const cx = n(a['cx']), cy = n(a['cy']), rx = s.t === 'circle' ? n(a['r']) : n(a['rx']), ry = s.t === 'circle' ? n(a['r']) : n(a['ry']);
      if (rx <= 0 || ry <= 0) return null;
      const pts: Pt[] = [];
      for (let k = 0; k < 24; k++) pts.push([cx + rx * Math.cos((k / 24) * 2 * Math.PI), cy + ry * Math.sin((k / 24) * 2 * Math.PI)]);
      return [{ pts, closed: true }];
    }
    case 'line':
      return [{ pts: [[n(a['x1']), n(a['y1'])], [n(a['x2']), n(a['y2'])]], closed: false }];
    case 'polyline':
    case 'polygon': {
      const v = String(a['points'] ?? '').trim().split(/[\s,]+/).map(Number);
      const pts: Pt[] = [];
      for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k]!, v[k + 1]!]);
      return pts.length > 1 ? [{ pts, closed: s.t === 'polygon' }] : null;
    }
    case 'path':
      return typeof a['d'] === 'string' ? pathPoints(a['d']) : null;
  }
}

// ---- jitter -------------------------------------------------------------------------------------------------------

const f2 = (v: number): string => (Math.round(v * 100) / 100).toString();

/** An outline redrawn by hand: long segments split, every point nudged, the result smoothed (quadratic midpoints). */
function rough(o: Outline, amount: number, rnd: () => number): string {
  const amp = (amount / 100) * 2;
  const pts: Pt[] = [];
  const src = o.closed ? [...o.pts, o.pts[0]!] : o.pts;
  for (let k = 0; k < src.length - 1; k++) {
    const [ax, ay] = src[k]!, [bx, by] = src[k + 1]!;
    const len = Math.hypot(bx - ax, by - ay);
    const parts = Math.max(1, Math.ceil(len / 18));
    // a hand bows a long stroke a little
    const bow = (rnd() - 0.5) * Math.min(len * 0.04, 6) * (amount / 100);
    const nx = len ? -(by - ay) / len : 0, ny = len ? (bx - ax) / len : 0;
    for (let p = 0; p < parts; p++) {
      const t = p / parts, b = Math.sin(Math.PI * t) * bow;
      pts.push([ax + (bx - ax) * t + nx * b + (rnd() - 0.5) * 2 * amp, ay + (by - ay) * t + ny * b + (rnd() - 0.5) * 2 * amp]);
    }
  }
  if (!o.closed) pts.push([src[src.length - 1]![0] + (rnd() - 0.5) * amp, src[src.length - 1]![1] + (rnd() - 0.5) * amp]);
  if (pts.length < 2) return '';
  let d = `M${f2(pts[0]![0])},${f2(pts[0]![1])}`;
  for (let k = 1; k < pts.length - 1; k++) {
    const [px, py] = pts[k]!, [qx, qy] = pts[k + 1]!;
    d += ` Q${f2(px)},${f2(py)} ${f2((px + qx) / 2)},${f2((py + qy) / 2)}`;
  }
  const last = pts[pts.length - 1]!;
  d += ` L${f2(last[0])},${f2(last[1])}`;
  return o.closed ? `${d} Z` : d;
}

// ---- fill patterns ------------------------------------------------------------------------------------------------

const MARKS: Readonly<Record<string, (c: string) => SceneNode[]>> = {
  hachure: (c) => [el('path', { d: 'M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4', stroke: c, 'stroke-width': 1.2 })],
  'cross-hatch': (c) => [el('path', { d: 'M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4 M-2,6 l4,4 M0,0 l8,8 M6,-2 l4,4', stroke: c, 'stroke-width': 1 })],
  dots: (c) => [el('circle', { cx: 4, cy: 4, r: 1.3, fill: c })],
  zigzag: (c) => [el('path', { d: 'M0,6 L2,2 L4,6 L6,2 L8,6', fill: 'none', stroke: c, 'stroke-width': 1 })],
};

/** The pattern id of a fill style in a colour (registered in `defs` the first time). */
function patternFor(style: FillStyle, color: string, opacity: number, env: LookEnv, defs: Map<string, SceneNode>): string {
  const id = `${env.idPrefix.replace(/[^\w-]/g, '')}fs-${style}-${color.replace(/[^\w]/g, '')}-${Math.round(opacity * 100)}`;
  if (!defs.has(id)) {
    const marks = MARKS[style]!(color);
    defs.set(id, def('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse' }, opacity < 1 ? [g({ opacity }, marks)] : marks, id));
  }
  return `url(#${id})`;
}

// ---- the pass -----------------------------------------------------------------------------------------------------

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * One shape of an item under the look; `seed` places it in its item. `weak`: the item has a label that does not stand
 * out on the page (drawn for a strong fill). `lost`: the fill and outline of a shape whose fill no longer sits behind
 * the labels (a pattern, none).
 */
function lookShape(s: SceneShape, fs: FillStyle, env: LookEnv, seed: string, defs: Map<string, SceneNode>, weak: boolean): { node: SceneNode; patterned: boolean; lost: string[] } {
  const a = s.attrs;
  const fillPaint = isPaint(a['fill']) ? a['fill'] : undefined;
  const strokePaint = isPaint(a['stroke']) ? a['stroke'] : undefined;
  if (!fillPaint && !strokePaint) return { node: s, patterned: false, lost: [] };
  let fill: string | undefined = fillPaint;
  let patterned = false;
  if (fillPaint && fs === 'none') fill = 'none';
  else if (fillPaint && fs !== 'solid') {
    // a fill the colour of the page would hatch invisibly: the outline's colour, faint, draws it; a strong fill under
    // a label that takes its colour hatches faint too
    const onPage = same(fillPaint, env.paper) || same(fillPaint, '#ffffff');
    fill = patternFor(fs, onPage && strokePaint ? strokePaint : fillPaint, onPage ? 0.35 : weak && ratio(fillPaint, env.paper) >= 3 ? 0.25 : 1, env, defs);
    patterned = true;
  }
  const lost = fillPaint && fill !== fillPaint ? [fillPaint, strokePaint ?? ''] : [];
  const res = (node: SceneNode): { node: SceneNode; patterned: boolean; lost: string[] } => ({ node, patterned, lost });
  if (env.handDrawn <= 0) return res(fill === fillPaint ? s : { ...s, attrs: { ...a, fill } });
  const outs = outlines(s);
  if (!outs) return res(fill === fillPaint ? s : { ...s, attrs: { ...a, fill } });
  const rnd = random(hash(seed));
  const stroke: SvgAttrs = Object.fromEntries(Object.entries(a).filter(([k]) => /^(stroke|marker|class|opacity|pointer-events|vector-effect)/.test(k) || k === 'stroke'));
  const parts: SceneNode[] = [];
  const closed = outs.filter((o) => o.closed);
  if (fill && fill !== 'none' && closed.length) parts.push(el('path', { d: closed.map((o) => rough(o, env.handDrawn * 0.6, rnd)).join(' '), fill, stroke: 'none', ...(a['fill-opacity'] !== undefined ? { 'fill-opacity': a['fill-opacity'] } : {}) }, 'f'));
  if (strokePaint) {
    const d1 = outs.map((o) => rough(o, env.handDrawn, rnd)).join(' ');
    const d2 = outs.map((o) => rough(o, env.handDrawn * 0.8, rnd)).join(' ');
    parts.push(el('path', { ...stroke, d: d1, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, 's1'));
    // the second stroke is lighter and carries no markers (an arrow head is drawn once)
    const { 'marker-start': _ms, 'marker-end': _me, 'marker-mid': _mm, ...plain } = stroke;
    parts.push(el('path', { ...plain, d: d2, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.75 }, 's2'));
  }
  const grp = g({}, parts, s.key !== undefined ? { key: s.key } : {});
  return res(grp);
}

/** A label's colour on the page: its own when it stands out there, else the lost fill's, the outline's or the ink. */
const pageColor = (color: unknown, lost: string[], env: LookEnv): unknown =>
  ratio(color, env.paper) >= AA ? color : ([...lost, env.ink].find((c) => c && ratio(c, env.paper) >= AA) ?? env.ink ?? color);

const SHAPE_TAGS: ReadonlySet<string> = new Set(['path', 'rect', 'ellipse', 'circle', 'line', 'polygon', 'polyline']);
const isShape = (n: SceneNode): n is SceneShape => SHAPE_TAGS.has(n.t);

/** The scene under the style's look: hand-drawn outlines and fill styles inside the item groups; `defs` takes the patterns. */
export function applyLook(body: readonly SceneNode[], defs: SceneNode[], env: LookEnv): SceneNode[] {
  if (env.handDrawn <= 0 && env.fillStyle === 'solid' && !hasOwnFills(env.meta)) return body as SceneNode[];
  const patterns = new Map<string, SceneNode>();
  const isText = (c: SceneNode): c is SceneNode & { t: 'text' } => c.t === 'text';
  const visit = (nodes: readonly SceneNode[], item: ItemRef | null, fs: FillStyle, path: string, weak: boolean): { out: SceneNode[]; patterned: boolean; lost: string[] } => {
    let any = false;
    const lost: string[] = [];
    const out = nodes.map((node, i) => {
      if (node.t === 'g') {
        if (/(^|\s)look-solid(\s|$)/.test(String(node.attrs['class'] ?? ''))) return node;
        const ref = node.item ?? item;
        // a label that does not stand out on the page (light text drawn for a dark fill)
        const w = (!node.item && weak) || node.children.some((c) => isText(c) && ratio(c.attrs['fill'], env.paper) < AA);
        const sub = visit(node.children, ref, node.item ? fillStyleOf(env, node.item) : fs, node.item ? `${node.item.kind}:${node.item.id}` : `${path}.${node.key ?? i}`, w);
        any ||= sub.patterned;
        // (an item's lost fills are its own labels' business)
        if (!node.item) lost.push(...sub.lost);
        if (!sub.patterned && !sub.lost.length) return { ...node, children: sub.out };
        // labels whose fill is a pattern or gone: the page's colour around them (a halo, on a pattern) and a colour
        // that stands out there
        return {
          ...node,
          children: sub.out.map((c) => {
            if (!isText(c)) return c;
            const fill = sub.lost.length ? pageColor(c.attrs['fill'], sub.lost, env) : c.attrs['fill'];
            const attrs = fill === c.attrs['fill'] ? c.attrs : { ...c.attrs, fill: fill as string };
            return { ...c, attrs: sub.patterned ? { 'paint-order': 'stroke', stroke: env.paper, 'stroke-width': 3, 'stroke-linejoin': 'round', ...attrs } : attrs };
          }),
        };
      }
      if (node.t === 'a') {
        const sub = visit(node.children, item, fs, `${path}.a${i}`, weak);
        any ||= sub.patterned;
        lost.push(...sub.lost);
        return { ...node, children: sub.out };
      }
      if (!item || !isShape(node)) return node;
      const r = lookShape(node, fs, env, `${path}.${node.key ?? i}`, patterns, weak);
      any ||= r.patterned;
      lost.push(...r.lost);
      return r.node;
    });
    return { out, patterned: any, lost };
  };
  const { out } = visit(body, null, env.fillStyle, '', false);
  defs.push(...patterns.values());
  return out;
}

/** Whether any item, preset or base style of the diagram sets a fill style (the pass runs then even in a solid look). */
function hasOwnFills(meta: DiagramMeta): boolean {
  const sets = (o: unknown): boolean => !!o && typeof o === 'object' && Object.values(o as Record<string, unknown>).some((m) => !!m && typeof m === 'object' && 'fillStyle' in m);
  return Object.values(KIND_TO_COLL).some((c) => sets(meta[c])) || Object.values(meta.styles).some(sets);
}

// ---- readable labels ----------------------------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };

/** The box of a shape (null for one this pass cannot read). */
function shapeBox(s: SceneShape): Box | null {
  const a = s.attrs;
  if (s.t === 'rect') return { x: n(a['x']), y: n(a['y']), w: n(a['width']), h: n(a['height']) };
  if (s.t === 'circle') return { x: n(a['cx']) - n(a['r']), y: n(a['cy']) - n(a['r']), w: 2 * n(a['r']), h: 2 * n(a['r']) };
  if (s.t === 'ellipse') return { x: n(a['cx']) - n(a['rx']), y: n(a['cy']) - n(a['ry']), w: 2 * n(a['rx']), h: 2 * n(a['ry']) };
  const outs = outlines(s);
  if (!outs) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of outs) for (const [x, y] of o.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** WCAG AA for large text (24px, or 18.66px bold). */
const AA_LARGE = 3;

/** The contrast a label needs: 3:1 when it is large text, else 4.5:1. */
function needs(t: SceneText): number {
  const size = n(t.attrs['font-size']), w = String(t.attrs['font-weight'] ?? '');
  return size >= 24 || (size >= 18.66 && (w === 'bold' || Number(w) >= 700)) ? AA_LARGE : AA;
}

/**
 * Every label in a colour that reads on what is behind it: its halo when it has one, else the smallest solid shape of
 * its item under it. A label below 4.5:1 there (3:1 for large text) takes the first of the ink, the paper, black and
 * white that reaches it (the mindmap's rule, for every diagram type): a fill picked from the palette or a classDef's
 * literal fill keeps readable text in every theme. Runs before the look, which then moves labels off patterned fills.
 */
export function readableLabels(body: readonly SceneNode[], env: { paper: string; ink?: string }): SceneNode[] {
  const pick = (bg: string, cur: unknown, min: number): string | null => {
    if (ratio(cur, bg) >= min) return null;
    const c = [env.ink, env.paper, '#000000', '#ffffff'].filter(judgeable);
    return c.find((x) => ratio(x, bg) >= min) ?? [...c].sort((p, q) => ratio(q, bg) - ratio(p, bg))[0] ?? null;
  };
  const shapesOf = (nodes: readonly SceneNode[], out: { box: Box; fill: string }[]): void => {
    for (const c of nodes) {
      if (c.t === 'g') { if (!c.item) shapesOf(c.children, out); continue; }
      if (c.t === 'a') { shapesOf(c.children, out); continue; }
      if (!isShape(c)) continue;
      const f = c.attrs['fill'];
      if (!judgeable(f)) continue;
      const b = shapeBox(c);
      if (b && b.w > 2 && b.h > 2) out.push({ box: b, fill: f });
    }
  };
  const fix = (nodes: readonly SceneNode[], shapes: { box: Box; fill: string }[]): SceneNode[] =>
    nodes.map((c) => {
      if (c.t === 'g') {
        if (c.item) {
          const own: { box: Box; fill: string }[] = [];
          shapesOf(c.children, own);
          return { ...c, children: fix(c.children, own) };
        }
        return { ...c, children: fix(c.children, shapes) };
      }
      if (c.t === 'a') return { ...c, children: fix(c.children, shapes) };
      if (c.t !== 'text' || !c.lines.length) return c;
      const halo = c.attrs['paint-order'] === 'stroke' && typeof c.attrs['stroke'] === 'string' ? (c.attrs['stroke'] as string) : null;
      let bg: string | null = halo;
      if (!bg) {
        const x = c.lines[0]!.x, y = c.lines.reduce((s, l) => s + l.y, 0) / c.lines.length;
        let best: { box: Box; fill: string } | null = null;
        for (const s of shapes) if (x >= s.box.x && x <= s.box.x + s.box.w && y >= s.box.y && y <= s.box.y + s.box.h && (!best || s.box.w * s.box.h < best.box.w * best.box.h)) best = s;
        bg = best?.fill ?? null;
      }
      if (!bg) return c;
      const col = pick(bg, c.attrs['fill'], needs(c));
      return col ? { ...c, attrs: { ...c.attrs, fill: col } } : c;
    });
  return fix(body, []);
}
