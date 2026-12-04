// Mindmaps stay readable in every built-in style × every built-in theme: label text against what is behind it (the
// fill, a pattern's lines and the halo, the page when unfilled) at WCAG AA, branches against the page at 3:1 (non-text
// contrast), the +N badge's count on the badge, and no label outside its node, over another node or under a branch.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { splitSource } from '../../../src/core/meta/index.js';
import { parse } from '../../../src/core/parse/index.js';
import { render } from '../../../src/core/render/index.js';
import type { MindmapGeometry } from '../../../src/core/render/types.js';
import type { SceneNode, SceneShape, SceneText } from '../../../src/core/scene/types.js';
import { contrastRatio } from '../../../src/core/theme/contrast.js';
import { BUILTIN_STYLES } from '../../../src/core/theme/style.js';
import { makeCtx, registry, THEME_IDS } from './helpers.js';

const EX = (f: string): string => readFileSync(join(__dirname, '../../../examples', f), 'utf8');

const SHAPES = `mindmap
  root((Readability check))
    sq[Square node]
      rd(Rounded node)
        ci((Circle))
          bg))Bang((
            cl)Cloud(
              hx{{Hexagon}}
                Plain at level seven
    long["A long label that has to wrap over several lines because it is long"]
      multi["\`**Bold** first line
second *italic* line\`"]
      tiny[x]
    Icons
      tabler:code Engineering
      bk[Book]
      ::icon(fa fa-book)
    deep(Deep nesting)
      level two
        level three
          level four
            level five
              level six
%%@ node deep {"collapsed":true}
`;
const WIDE = `mindmap\n  root[Wide map]\n${Array.from({ length: 14 }, (_, i) => `    Topic number ${i + 1}\n      Child ${i + 1} a\n      Child ${i + 1} b\n`).join('')}`;
const SAMPLES: [string, string][] = [['product-mindmap', EX('product-mindmap.mmdx')], ['study-notes', EX('study-notes.mmdx')], ['shapes', SHAPES], ['wide', WIDE]];

type Box = { x: number; y: number; w: number; h: number };
const hex = (c: unknown): string | null => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
const cr = (a: string, b: string): number => contrastRatio(a, b) ?? 21;
/** `c` at `op` over `under` (#hex). */
function blend(c: string, op: number, under: string): string {
  const p = (h: string, i: number): number => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(c, i) * op + p(under, i) * (1 - op)).toString(16).padStart(2, '0')).join('')}`;
}
const inter = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

interface Ground {
  solid: string[];
  /** Pattern line colours, blended over the page. */
  lines: string[];
  empty: boolean;
}

/** The texts and grounds of one item group (a `look-solid` group, the +N badge, apart). */
function collect(n: SceneNode, page: string, out: { texts: SceneText[]; ground: Ground; badges: { fill: string; text: SceneText }[] }): void {
  if (n.t === 'g' || n.t === 'a') {
    if (n.t === 'g' && /\blook-solid\b/.test(String(n.attrs['class'] ?? ''))) {
      const r = n.children.find((c): c is SceneShape => c.t === 'rect'), t = n.children.find((c): c is SceneText => c.t === 'text');
      if (r && t && hex(r.attrs['fill'])) out.badges.push({ fill: hex(r.attrs['fill'])!, text: t });
      return;
    }
    for (const c of n.children) collect(c, page, out);
    return;
  }
  if (n.t === 'text') return void out.texts.push(n);
  if (n.t === 'image' || !('attrs' in n)) return;
  const f = n.attrs['fill'];
  const m = typeof f === 'string' ? /fs-[\w-]+?-([0-9a-f]{6})-(\d+)\)$/i.exec(f) : null;
  if (m) out.ground.lines.push(blend(`#${m[1]}`, Number(m[2]) / 100, page));
  else if (hex(f)) out.ground.solid.push(hex(f)!);
  else if (f === 'none' || f === 'transparent') out.ground.empty = true;
}

/** Text line boxes (static measurer), the font and anchor as drawn. */
function textBox(t: SceneText, measure: ReturnType<typeof makeCtx>['measure']): Box | null {
  const size = Number(t.attrs['font-size'] ?? 16), font = { size, weight: Number(t.attrs['font-weight'] ?? 400), family: String(t.attrs['font-family'] ?? 'sans-serif') };
  let b: Box | null = null;
  for (const l of t.lines) {
    if (!l.text.trim()) continue;
    const w = measure.width(l.text, font);
    const x = l.anchor === 'start' || t.attrs['text-anchor'] === 'start' ? l.x : l.x - w / 2;
    const r = { x, y: l.y - size * 0.45, w, h: size * 0.9 };
    b = b ? { x: Math.min(b.x, r.x), y: Math.min(b.y, r.y), w: Math.max(b.x + b.w, r.x + r.w) - Math.min(b.x, r.x), h: Math.max(b.y + b.h, r.y + r.h) - Math.min(b.y, r.y) } : r;
  }
  return b;
}

/** Points along a branch's cubic (`M a C c1 c2 b`). */
function bezier(d: string): [number, number][] {
  const v = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const [x0, y0, x1, y1, x2, y2, x3, y3] = v as [number, number, number, number, number, number, number, number];
  const out: [number, number][] = [];
  for (let k = 2; k < 39; k++) {
    const t = k / 40, u = 1 - t;
    out.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
  }
  return out;
}

function check(src: string, themeId: string, styleId: string): string[] {
  const { doc } = splitSource(src);
  const theme = registry.get(themeId, styleId);
  const ctx = makeCtx(theme, doc.meta);
  const result = render(parse(doc.code), doc.meta, theme, ctx);
  const page = hex(result.page.background) ?? hex(ctx.color(theme.palette['paper']))!;
  const geom = result.geom as MindmapGeometry;
  const bad: string[] = [];
  const labels = new Map<string, Box>();
  const walk = (n: SceneNode): void => {
    if (n.t !== 'g') return;
    if (n.key?.startsWith('branch:node:')) {
      const id = n.key.slice('branch:node:'.length);
      let stroke: string | null = null;
      const find = (x: SceneNode): void => {
        if (stroke) return;
        if (x.t === 'g') x.children.forEach(find);
        else if ('attrs' in x && hex(x.attrs['stroke'])) stroke = hex(x.attrs['stroke']);
      };
      find(n);
      if (stroke && cr(stroke, page) < 3) bad.push(`branch ${id} ${stroke} on ${page}: ${cr(stroke, page).toFixed(2)}`);
      return;
    }
    if (n.item?.kind === 'node') {
      const id = n.item.id;
      const c = { texts: [] as SceneText[], ground: { solid: [], lines: [], empty: false } as Ground, badges: [] as { fill: string; text: SceneText }[] };
      n.children.forEach((x) => collect(x, page, c));
      for (const t of c.texts) {
        const col = hex(t.attrs['fill']);
        if (!col || !t.lines.some((l) => l.text.trim())) continue;
        const size = Number(t.attrs['font-size'] ?? 16), weight = Number(t.attrs['font-weight'] ?? 400);
        const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
        const halo = t.attrs['paint-order'] === 'stroke' ? hex(t.attrs['stroke']) : null;
        // what the glyphs stand on: the halo, else the solid fill, else the page (a pattern's gaps, no fill)
        const near = halo ? [halo] : c.ground.solid.length ? c.ground.solid : [page];
        for (const g of near) if (cr(col, g) < need) bad.push(`${id} text ${col} on ${g}: ${cr(col, g).toFixed(2)} < ${need}`);
        // a pattern's lines around the glyphs must not drown them
        for (const g of c.ground.lines) if (cr(col, g) < 3) bad.push(`${id} text ${col} over pattern lines ${g}: ${cr(col, g).toFixed(2)} < 3`);
        if (!c.ground.solid.length && !halo && c.ground.lines.length) bad.push(`${id} text on a pattern without a halo`);
        const b = textBox(t, ctx.measure);
        if (b) labels.set(id, labels.has(id) ? (() => { const a = labels.get(id)!; const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; })() : b);
      }
      for (const { fill, text } of c.badges) {
        const col = hex(text.attrs['fill']);
        if (col && cr(col, fill) < 4.5) bad.push(`${id} badge ${col} on ${fill}: ${cr(col, fill).toFixed(2)}`);
      }
      return;
    }
    n.children.forEach(walk);
  };
  result.body.forEach(walk);
  // geometry: a label inside its node (a circle's inside its circle), clear of other nodes and of branches
  const boxes = [...geom.nodes].filter(([, b]) => !b.hidden).map(([id, b]) => ({ id, b, box: { x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h } }));
  for (const [id, L] of labels) {
    const own = geom.nodes.get(id)!;
    if (own.asset) continue;
    const box = { x: own.x - own.w / 2, y: own.y - own.h / 2, w: own.w, h: own.h };
    if (L.x < box.x - 1 || L.y < box.y - 1 || L.x + L.w > box.x + box.w + 1 || L.y + L.h > box.y + box.h + 1) bad.push(`${id} label outside its node`);
    if (own.shape === 'circle') {
      const r = Math.min(own.w, own.h) / 2;
      for (const [x, y] of [[L.x, L.y], [L.x + L.w, L.y], [L.x, L.y + L.h], [L.x + L.w, L.y + L.h]] as const)
        if (Math.hypot(x - own.x, y - own.y) > r + 1) bad.push(`${id} label outside its circle`);
    }
    for (const o of boxes) if (o.id !== id && inter(L, o.box) > 2) bad.push(`${id} label over node ${o.id}`);
  }
  for (const [to, d] of geom.branches)
    for (const [x, y] of bezier(d))
      for (const [id, L] of labels) if (x > L.x && x < L.x + L.w && y > L.y && y < L.y + L.h) bad.push(`branch to ${to} crosses the label of ${id}`);
  return [...new Set(bad)];
}

describe('mindmap readability: every built-in style × every built-in theme', () => {
  for (const [name, src] of SAMPLES)
    for (const style of BUILTIN_STYLES.map((s) => s.id))
      it(`${name} · ${style}`, () => {
        const out = THEME_IDS.flatMap((t) => check(src, t, style).map((m) => `${t}: ${m}`));
        expect(out).toEqual([]);
      });

  it('a label written for a dark fill reads once the fill is hatched; the check catches a label wider than its node', () => {
    // a node's own light label on its own dark fill, hatched by Sketch: the label takes the fill's colour
    const src = 'mindmap\n  root((Root))\n    a[A]\n%%@ node root {"text":"@paper","fill":"@charcoal"}';
    expect(check(src, 'default-light', 'sketch')).toEqual([]);
    expect(check('mindmap\n  root[Root]\n    a[Alpha beta gamma]\n%%@ node a {"w":40}', 'default-light', 'clean')).toContain('a label outside its node');
  });
});
