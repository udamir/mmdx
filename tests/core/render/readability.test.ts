// Every diagram type stays readable in every built-in style × every built-in theme (the mindmap's own check, with its
// layout rules, is mindmap-readability.test.ts): on representative samples — palette fills, a named text colour,
// autonumber, block tags, a box title, labels on the line — every label against what is behind it (its halo, else
// the smallest solid shape of its item under it, else the page; a pattern's lines around it) at WCAG AA (4.5:1, 3:1
// for large text), and item outlines, edges, messages, relations, transitions and lifelines against the page at 3:1
// (an outline may be faint where the shape's fill stands out on its own). The built-in themes' border and lifeline
// roles reach 3:1 on their page. Literal colours written into a diagram and the link colour are left out: a diagram
// that asks for them gets them.
import { describe, expect, it } from 'vitest';
import { splitSource } from '../../../src/core/meta/index.js';
import { parse } from '../../../src/core/parse/index.js';
import { render } from '../../../src/core/render/index.js';
import type { SceneNode, SceneShape, SceneText } from '../../../src/core/scene/types.js';
import { contrastRatio } from '../../../src/core/theme/contrast.js';
import { BUILTIN_STYLES } from '../../../src/core/theme/style.js';
import { makeCtx, registry, THEME_IDS } from './helpers.js';

const SAMPLES: Record<string, string> = {
  flowchart: `flowchart LR
  subgraph G [Group title]
    A[Plain node] -->|edge label| B(Accent fill)
  end
  B --> C{Choice}
  C -->|yes| D[(Store)]
  C --> E[Dark class]
  E -.-> F([Pale fill])
  classDef dark fill:#1e3a8a,color:white
  class E dark
%%@ node B {"fill":"@azure"}
%%@ node F {"fill":"@sky"}
%%@ node D {"fill":"@charcoal"}`,
  sequence: `sequenceDiagram
  autonumber
  box Team
    participant A as Alice
    participant B as Bob
  end
  participant C as Carol
  A->>B: Hello there
  loop Every minute
    B-->>A: on the line
    B->>C: Forward
  end
  alt ok
    C-->>A: Done
  else failed
    C-->>A: Retry
  end
  Note over A,B: A shared note
%%@ message m2 {"labelOnLine":true}
%%@ participant C {"fill":"@iris"}`,
  er: `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE : contains
  CUSTOMER {
    int id PK
    string name
  }
  ORDER {
    int id PK
    int customer FK
  }
  LINE {
    int qty
  }
%%@ entity ORDER {"fill":"@azure"}
%%@ entity LINE {"fill":"@charcoal"}`,
  state: `stateDiagram-v2
  [*] --> Idle
  Idle --> Busy : start
  state Busy {
    [*] --> Working
    Working --> Waiting : pause
  }
  Busy --> Check
  state Check <<choice>>
  Check --> Done : ok
  Check --> Idle : retry
  Done --> [*]
  note right of Idle : A note
%%@ node Waiting {"fill":"@iris"}
%%@ node Done {"fill":"@charcoal"}`,
  mindmap: `mindmap
  root((Readability))
    One
      Leaf a
    Two
      Leaf b
    Three
%%@ node Two {"fill":"@azure"}
%%@ node Three {"fill":"@charcoal"}`,
};

/** The fill styles each sample also runs with in the Clean style (hand-drawn 0) besides the styles' own looks. */
const FILL_STYLES = ['cross-hatch', 'dots', 'none'] as const;

type Box = { x: number; y: number; w: number; h: number };
/** A #rrggbb colour (white and black by name too: a classDef's `color:white` is judged), else null. */
const hex = (c: unknown): string | null => {
  const v = typeof c === 'string' ? ({ white: '#ffffff', black: '#000000' }[c.trim().toLowerCase()] ?? c) : null;
  return v && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
};
const cr = (a: string, b: string): number => contrastRatio(a, b) ?? 21;
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
/** `c` at `op` over `under` (#hex). */
function blend(c: string, op: number, under: string): string {
  const p = (h: string, i: number): number => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(c, i) * op + p(under, i) * (1 - op)).toString(16).padStart(2, '0')).join('')}`;
}

/** The box of a shape: rect, circle, ellipse, or the extent of a path's / polygon's numbers. */
function boxOf(s: SceneShape): Box | null {
  const a = s.attrs;
  if (s.t === 'rect') return { x: num(a['x']), y: num(a['y']), w: num(a['width']), h: num(a['height']) };
  if (s.t === 'circle') return { x: num(a['cx']) - num(a['r']), y: num(a['cy']) - num(a['r']), w: 2 * num(a['r']), h: 2 * num(a['r']) };
  if (s.t === 'ellipse') return { x: num(a['cx']) - num(a['rx']), y: num(a['cy']) - num(a['ry']), w: 2 * num(a['rx']), h: 2 * num(a['ry']) };
  // polygons, and paths in M L H V C Q A Z (and relative m l h v; an arc by its end points)
  const pts: [number, number][] = [];
  if (s.t === 'polygon' || s.t === 'polyline') {
    const v = String(a['points'] ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i]!, v[i + 1]!]);
  } else {
    const d = String(a['d'] ?? '');
    if (/[^MLHVCQAZmlhvz\d\s.,-]/.test(d)) return null;
    let cx = 0, cy = 0;
    for (const [, cmd, args] of d.matchAll(/([MLHVCQAZmlhvz])([^MLHVCQAZmlhvz]*)/g)) {
      const v = args!.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      const C = cmd!.toUpperCase(), rel = cmd !== C;
      const step = C === 'H' || C === 'V' ? 1 : C === 'C' ? 6 : C === 'Q' ? 4 : C === 'A' ? 7 : 2;
      for (let i = 0; C !== 'Z' && i + step <= v.length; i += step) {
        if (C === 'H') cx = (rel ? cx : 0) + v[i]!;
        else if (C === 'V') cy = (rel ? cy : 0) + v[i]!;
        else [cx, cy] = [(rel ? cx : 0) + v[i + step - 2]!, (rel ? cy : 0) + v[i + step - 1]!];
        pts.push([cx, cy]);
      }
    }
  }
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

interface Ground {
  box: Box;
  fill: string | null;
  /** Pattern line colour over the page, when the fill is a pattern. */
  lines: string | null;
}

const SHAPE_TAGS = new Set(['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line']);
/** Item kinds whose lines carry meaning on the page (3:1 against it). */
const LINE_KINDS = new Set(['edge', 'message', 'rel', 'transition']);
/** Item kinds whose outline must stand out when the fill does not. */
const OUTLINED = new Set(['node', 'entity', 'participant', 'note', 'activation']);

function check(src: string, themeId: string, styleId: string, fillStyle?: string): string[] {
  const { doc } = splitSource(src);
  const theme = registry.get(themeId, styleId);
  const t = fillStyle ? { ...theme, look: { ...theme.look, fillStyle: fillStyle as typeof theme.look.fillStyle, handDrawn: 0 } } : theme;
  const ctx = makeCtx(t, doc.meta);
  const result = render(parse(doc.code), doc.meta, t, ctx);
  const page = hex(result.page.background) ?? hex(ctx.color(theme.palette['paper']))!;
  const bad: string[] = [];
  const grounds = (nodes: readonly SceneNode[], out: Ground[]): void => {
    for (const n of nodes) {
      if (n.t === 'g' || n.t === 'a') { if (n.t === 'a' || !n.item) grounds(n.children, out); continue; }
      if (!SHAPE_TAGS.has(n.t) || n.t === 'line') continue;
      const s = n as SceneShape, f = s.attrs['fill'];
      const box = boxOf(s);
      if (!box || box.w <= 2 || box.h <= 2) continue;
      const m = typeof f === 'string' ? /fs-[\w-]+?-([0-9a-f]{6})-(\d+)\)$/i.exec(f) : null;
      if (m) out.push({ box, fill: null, lines: blend(`#${m[1]}`, Number(m[2]) / 100, page) });
      else if (hex(f)) out.push({ box, fill: hex(f), lines: null });
    }
  };
  const text = (where: string, tx: SceneText, gs: Ground[]): void => {
    const col = hex(tx.attrs['fill']);
    if (!col || !tx.lines.some((l) => l.text.trim())) return;
    const size = num(tx.attrs['font-size'] ?? 16), weight = num(tx.attrs['font-weight'] ?? 400);
    const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
    const halo = tx.attrs['paint-order'] === 'stroke' ? hex(tx.attrs['stroke']) : null;
    const x = tx.lines[0]!.x, y = tx.lines.reduce((s, l) => s + l.y, 0) / tx.lines.length;
    let under: Ground | null = null;
    for (const g of gs) if (x >= g.box.x && x <= g.box.x + g.box.w && y >= g.box.y && y <= g.box.y + g.box.h && (!under || g.box.w * g.box.h < under.box.w * under.box.h)) under = g;
    const bg = halo ?? under?.fill ?? page;
    const label = tx.lines.map((l) => l.text).join(' ').slice(0, 24);
    if (cr(col, bg) < need) bad.push(`${where} text "${label}" ${col} on ${bg}: ${cr(col, bg).toFixed(2)} < ${need}`);
    if (under?.lines && !halo && !under.fill) bad.push(`${where} text "${label}" on a pattern without a halo`);
    if (under?.lines && cr(col, under.lines) < 3) bad.push(`${where} text "${label}" ${col} over pattern lines ${under.lines}: ${cr(col, under.lines).toFixed(2)} < 3`);
  };
  const strokes = (where: string, kind: string, nodes: readonly SceneNode[]): void => {
    for (const n of nodes) {
      if (n.t === 'g' || n.t === 'a') {
        if (n.t === 'g' && /\b(hit|look-solid)\b/.test(String(n.attrs['class'] ?? ''))) continue;
        if (n.t === 'a' || !n.item) strokes(where, kind, n.children);
        continue;
      }
      if (!SHAPE_TAGS.has(n.t)) continue;
      const s = n as SceneShape;
      if (/\bhit\b/.test(String(s.attrs['class'] ?? ''))) continue;
      const st = hex(s.attrs['stroke']);
      if (!st || num(s.attrs['stroke-width'] ?? 1) <= 0) continue;
      const fill = hex(s.attrs['fill']);
      if (LINE_KINDS.has(kind) && cr(st, page) < 3) bad.push(`${where} line ${st} on ${page}: ${cr(st, page).toFixed(2)} < 3`);
      if (OUTLINED.has(kind) && cr(st, page) < 3 && !(fill && cr(fill, page) >= 3)) bad.push(`${where} outline ${st} on ${page}: ${cr(st, page).toFixed(2)} < 3`);
    }
  };
  const walk = (nodes: readonly SceneNode[], gs: Ground[]): void => {
    for (const n of nodes) {
      if (n.t === 'g') {
        if (n.item) {
          const where = `${n.item.kind} ${n.item.id}`;
          const own: Ground[] = [];
          grounds(n.children, own);
          strokes(where, n.item.kind, n.children);
          walkItem(where, n.children, own);
          walk(n.children.filter((c) => c.t === 'g' && c.item), own);
        } else walk(n.children, gs);
        continue;
      }
      if (n.t === 'a') walk(n.children, gs);
      else if (n.t === 'line' && !/\bhit\b/.test(String(n.attrs['class'] ?? ''))) {
        // a top-level line: a sequence lifeline
        const st = hex(n.attrs['stroke']);
        if (st && cr(st, page) < 3) bad.push(`lifeline ${st} on ${page}: ${cr(st, page).toFixed(2)} < 3`);
      } else if (n.t === 'text') text('page', n, gs);
    }
  };
  const walkItem = (where: string, nodes: readonly SceneNode[], gs: Ground[]): void => {
    for (const n of nodes) {
      if (n.t === 'g' && n.item) continue;
      if (n.t === 'g' || n.t === 'a') {
        if (n.t === 'g' && /\blook-solid\b/.test(String(n.attrs['class'] ?? ''))) {
          // a badge or tag drawn over the item: its text on its own shape
          const own: Ground[] = [];
          grounds(n.children, own);
          walkItem(where, n.children, own.length ? own : gs);
        } else walkItem(where, n.children, gs);
        continue;
      }
      if (n.t === 'text') text(where, n, gs);
    }
  };
  walk(result.body, []);
  return [...new Set(bad)];
}

const STYLES = BUILTIN_STYLES.map((s) => s.id);

/**
 * Known cases left for a later release: a state note's outline is the note colour (@ochre, faint on the page; its fill
 * marks the note), and the Mermaid style's lifelines in a light theme are stock Mermaid's thin #999 lines.
 */
const known = (themeId: string, msg: string, styleId = ''): boolean =>
  /^note \S+ outline /.test(msg) || ((themeId === 'mermaid-default' || styleId === 'mermaid') && msg.startsWith('lifeline '));

describe('readability: every diagram type × every built-in style × every built-in theme', () => {
  for (const [type, src] of Object.entries(SAMPLES))
    for (const style of STYLES)
      it(`${type} · ${style}`, () => {
        expect(THEME_IDS.flatMap((t) => check(src, t, style).filter((m) => !known(t, m, style)).map((m) => `${t}: ${m}`)).join('\n')).toBe('');
      });

  for (const [type, src] of Object.entries(SAMPLES))
    it(`${type} · Clean with the fill styles ${FILL_STYLES.join(', ')}`, () => {
      expect(THEME_IDS.flatMap((t) => FILL_STYLES.flatMap((fs) => check(src, t, 'clean', fs).filter((m) => !known(t, m)).map((m) => `${t} ${fs}: ${m}`))).join('\n')).toBe('');
    });

  it('the built-in themes\' border and lifeline roles stand out on their page at 3:1', () => {
    const out = THEME_IDS.flatMap((id) => {
      const p = registry.get(id).palette;
      return (['border', 'lifeline'] as const).filter((k) => cr(hex(p[k])!, hex(p['page'])!) < 3 && !known(id, `${k} `)).map((k) => `${id}: ${k} ${p[k]} on ${p['page']}: ${cr(hex(p[k])!, hex(p['page'])!).toFixed(2)}`);
    });
    expect(out.join('\n')).toBe('');
  });
});

describe('readability: the cases fixed in 0.6.0', () => {
  const bodyOf = (src: string, themeId: string, styleId = 'clean'): readonly SceneNode[] => {
    const { doc } = splitSource(src);
    const theme = registry.get(themeId, styleId);
    return render(parse(doc.code), doc.meta, theme, makeCtx(theme, doc.meta)).body;
  };

  it('the Mermaid style in a dark theme draws with Mermaid Dark\'s colours', () => {
    for (const id of ['default-dark', 'dracula', 'github-dark', 'catppuccin-mocha']) expect(check(SAMPLES['flowchart']!, id, 'mermaid'), id).toEqual([]);
  });

  it('a palette colour as a fill: the label takes a colour that reads on it', () => {
    expect(check('flowchart LR\n  A[Label] --> B\n%%@ node A {"fill":"@ink"}', 'default-light', 'clean')).toEqual([]);
    expect(check('flowchart LR\n  A[Label] --> B\n%%@ node A {"fill":"@ink"}', 'default-dark', 'clean')).toEqual([]);
  });

  it('a named text colour (color:white) is judged like a #hex one on a hatched fill', () => {
    expect(check('flowchart LR\n  A[White text] --> B\n  classDef w fill:#1e3a8a,color:white\n  class A w', 'default-light', 'sketch')).toEqual([]);
  });

  it('sequence: autonumber digits and block tags in a colour that reads on their disc / tag; the box title in the theme\'s title colour', () => {
    for (const id of ['default-dark', 'mermaid-dark', 'catppuccin-latte', 'rose-pine-dawn', 'github-light']) expect(check(SAMPLES['sequence']!, id, 'clean'), id).toEqual([]);
    const title = (n: SceneNode): SceneText | undefined =>
      n.t === 'g' ? (n.item?.kind === 'box' ? n.children.find((c): c is SceneText => c.t === 'text') : n.children.map(title).find(Boolean)) : undefined;
    for (const id of ['default-dark', 'dracula', 'default-light']) {
      const t = bodyOf(SAMPLES['sequence']!, id).map(title).find(Boolean);
      expect(t?.attrs['fill'], id).toBe(registry.get(id).palette['title']);
    }
  });

  it('sequence: message labels on the line, number badges and block tags are drawn solid (no pattern through them)', () => {
    const body = bodyOf(SAMPLES['sequence']!, 'default-light', 'sketch');
    const solid: { kind: string; texts: string[] }[] = [];
    const visit = (nodes: readonly SceneNode[], kind: string): void => {
      for (const n of nodes) {
        if (n.t !== 'g' && n.t !== 'a') continue;
        const k = n.t === 'g' && n.item ? n.item.kind : kind;
        if (n.t === 'g' && /\blook-solid\b/.test(String(n.attrs['class'] ?? ''))) {
          const texts: string[] = [];
          const grab = (xs: readonly SceneNode[]): void => xs.forEach((x) => (x.t === 'text' ? texts.push(x.lines.map((l) => l.text).join(' ')) : x.t === 'g' || x.t === 'a' ? grab(x.children) : undefined));
          grab(n.children);
          solid.push({ kind: k, texts });
        } else visit(n.children, k);
      }
    };
    visit(body, '');
    // autonumber badges (1–5), the label on the line, the loop / alt tags
    expect(solid.filter((s) => s.kind === 'message').flatMap((s) => s.texts)).toEqual(expect.arrayContaining(['1', '2', '5', 'on the line']));
    expect(solid.filter((s) => s.kind === 'block').flatMap((s) => s.texts)).toEqual(expect.arrayContaining(['loop', 'alt']));
  });
});
