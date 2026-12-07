// Sequence blocks' labels over what crosses them: a block's frame (its fill, its sections' dashed lines) is drawn
// under the lifelines, the processes, the notes and the messages; its kind tag, its condition and its sections'
// labels are a part of the block drawn after the lifelines and the processes (each text on a backdrop of the colour
// behind it), still under the notes and the messages. Every block kind, nested blocks, several processes, the three
// built-in styles.
import { describe, expect, it } from 'vitest';
import { splitSource } from '../../../src/core/meta/index.js';
import { parse } from '../../../src/core/parse/index.js';
import { render } from '../../../src/core/render/index.js';
import type { SceneNode } from '../../../src/core/scene/types.js';
import { makeCtx, registry } from './helpers.js';

const STYLES = ['clean', 'sketch', 'mermaid'] as const;

/** A block of each kind with its sections, crossed by two processes of A and one of B. */
const KINDS: Record<string, string> = {
  loop: 'loop every minute\n    B-->>A: tick\n  end',
  opt: 'opt response code > 200\n    B-->>A: error\n  end',
  alt: 'alt cache hit\n    B-->>A: cached\n  else cache miss\n    B->>B: load\n  end',
  par: 'par fan out\n    A->>B: ping\n  and fan in\n    B-->>A: pong\n  end',
  critical: 'critical lock held\n    A->>B: write\n  option timeout\n    A->>A: retry\n  end',
  break: 'break quota exceeded\n    B-->>A: 429\n  end',
  rect: 'rect rgb(200, 220, 255)\n    A->>B: inside\n  end',
};
const sample = (body: string): string => `sequenceDiagram
  participant A as Client
  participant B as Server
  activate A
  A->>+B: request
  activate A
  ${body}
  Note over A,B: a note
  deactivate A
  B-->>-A: done
  deactivate A`;

const NESTED = `sequenceDiagram
  participant A as Client
  participant B as Server
  participant C as Store
  activate A
  A->>+B: request
  loop every retry
    B->>+C: read
    alt found
      C-->>B: row
      opt stale
        B->>C: refresh
      end
    else missing
      C-->>-B: none
    end
  end
  B-->>-A: done
  deactivate A`;

interface Order {
  frames: Map<string, number>;
  labels: Map<string, number>;
  acts: number[];
  lifelines: number[];
  messages: number[];
  notes: number[];
}

function bodyOf(src: string, styleId: string, themeId = 'default-dark'): readonly SceneNode[] {
  const { doc } = splitSource(src);
  const theme = registry.get(themeId, styleId);
  return render(parse(doc.code), doc.meta, theme, makeCtx(theme, doc.meta)).body;
}

const cls = (n: SceneNode): string => (n.t === 'g' ? String(n.attrs['class'] ?? '') : '');
const isLabel = (n: SceneNode): boolean => /\bblock-label\b/.test(cls(n));

/** The places of the top-level items in the drawing order. */
function orderOf(body: readonly SceneNode[]): Order {
  const o: Order = { frames: new Map(), labels: new Map(), acts: [], lifelines: [], messages: [], notes: [] };
  body.forEach((n, i) => {
    if (n.t === 'g' && n.item) {
      const { kind, id } = n.item;
      if (kind === 'block') (isLabel(n) ? o.labels : o.frames).set(id, i);
      else if (kind === 'activation') o.acts.push(i);
      else if (kind === 'message') o.messages.push(i);
      else if (kind === 'note') o.notes.push(i);
    } else if (n.t === 'line' && String(n.key ?? '').startsWith('lifeline:')) o.lifelines.push(i);
  });
  return o;
}

const texts = (nodes: readonly SceneNode[]): string[] =>
  nodes.flatMap((n) => (n.t === 'text' ? [n.lines.map((l) => l.text).join(' ')] : n.t === 'g' || n.t === 'a' ? texts(n.children) : []));
const itemGroups = (body: readonly SceneNode[], id: string): SceneNode[] => body.filter((n) => n.t === 'g' && n.item?.kind === 'block' && n.item.id === id);

/** The drawing-order rule, for every block of the picture. */
function expectRule(body: readonly SceneNode[], where: string): void {
  const o = orderOf(body);
  const max = (xs: number[]): number => Math.max(-1, ...xs);
  const min = (xs: number[]): number => Math.min(Infinity, ...xs);
  expect(o.acts.length, `${where}: processes drawn`).toBeGreaterThan(0);
  for (const [id, i] of o.frames) {
    // the frame (and its fill) under everything that crosses it
    expect(i, `${where}: frame ${id} before the lifelines`).toBeLessThan(min(o.lifelines));
    expect(i, `${where}: frame ${id} before the processes`).toBeLessThan(min(o.acts));
    expect(i, `${where}: frame ${id} before the messages`).toBeLessThan(min(o.messages));
    expect(i, `${where}: frame ${id} before the notes`).toBeLessThan(min(o.notes));
    // no text in the frame: the tag, the condition and the sections' labels are the label part's
    expect(texts((body[i] as { children: SceneNode[] }).children), `${where}: frame ${id} texts`).toEqual([]);
  }
  for (const [id, i] of o.labels) {
    expect(i, `${where}: labels of ${id} after the lifelines`).toBeGreaterThan(max(o.lifelines));
    expect(i, `${where}: labels of ${id} after the processes`).toBeGreaterThan(max(o.acts));
    // after every frame (an inner block's fill never covers an outer block's labels)
    expect(i, `${where}: labels of ${id} after the frames`).toBeGreaterThan(max([...o.frames.values()]));
    // messages and notes stay on top
    expect(i, `${where}: labels of ${id} before the messages`).toBeLessThan(min(o.messages));
    expect(i, `${where}: labels of ${id} before the notes`).toBeLessThan(min(o.notes));
  }
}

describe('sequence block labels are drawn over lifelines and processes, frames under them', () => {
  for (const style of STYLES)
    for (const [kind, body] of Object.entries(KINDS))
      it(`${kind} · ${style}`, () => {
        const pic = bodyOf(sample(body), style);
        expectRule(pic, `${kind} ${style}`);
        const o = orderOf(pic);
        expect([...o.frames.keys()]).toEqual(['b1']);
        // a highlight (rect) has no tag and no condition: no label part
        expect([...o.labels.keys()]).toEqual(kind === 'rect' ? [] : ['b1']);
        if (kind === 'rect') return;
        const label = texts(itemGroups(pic, 'b1').filter(isLabel));
        expect(label[0]).toBe(kind);
        const sections = { alt: '[cache miss]', par: '[fan in]', critical: '[timeout]' }[kind as 'alt'];
        if (sections) expect(label).toContain(sections);
      });

  for (const style of STYLES)
    it(`nested blocks and several processes · ${style}`, () => {
      const pic = bodyOf(NESTED, style);
      expectRule(pic, `nested ${style}`);
      const o = orderOf(pic);
      expect([...o.frames.keys()].sort()).toEqual(['b1', 'b2', 'b3']);
      // outer first, for the frames and for the labels
      expect([...o.frames.keys()]).toEqual(['b1', 'b2', 'b3']);
      expect([...o.labels.keys()]).toEqual(['b1', 'b2', 'b3']);
      expect(o.acts.length).toBe(3);
    });

  it('every built-in theme keeps the rule', () => {
    for (const theme of ['default-light', 'default-dark', 'mermaid-default', 'mermaid-dark', 'dracula'])
      for (const style of STYLES) expectRule(bodyOf(sample(KINDS['alt']!), style, theme), `${theme} ${style}`);
  });
});

describe('sequence block labels: backdrops, the look and hit testing', () => {
  /** The look-solid groups of a block's label part: their backdrop's fill and their text. */
  const backdrops = (pic: readonly SceneNode[], id: string): { fill: unknown; text: string }[] => {
    const out: { fill: unknown; text: string }[] = [];
    for (const g of itemGroups(pic, id).filter(isLabel))
      for (const c of (g as { children: SceneNode[] }).children)
        if (c.t === 'g' && /\blook-solid\b/.test(cls(c)) && c.children[0]?.t === 'rect') out.push({ fill: c.children[0].attrs['fill'], text: texts(c.children).join(' ') });
    return out;
  };

  it('the condition and the sections\' labels stand on a backdrop of the block\'s fill (solid), of the page (patterned)', () => {
    const clean = bodyOf(sample(KINDS['alt']!), 'clean');
    const frameFill = (pic: readonly SceneNode[]): unknown => ((itemGroups(pic, 'b1').find((n) => !isLabel(n)) as { children: SceneNode[] }).children.find((c) => c.t === 'rect') as { attrs: Record<string, unknown> } | undefined)?.attrs['fill'];
    const fill = frameFill(clean);
    expect(backdrops(clean, 'b1')).toEqual([{ fill, text: '[cache hit]' }, { fill, text: '[cache miss]' }]);
    // the Sketch style hatches the block: the labels stand on the page's colour, as the look's halo (the page of a
    // message label on the line outside any block is that colour too)
    const sketch = bodyOf(sample(KINDS['alt']!), 'sketch', 'default-light');
    const b = backdrops(sketch, 'b1');
    expect(b.map((x) => x.text)).toEqual(['[cache hit]', '[cache miss]']);
    const page = bodyOf('sequenceDiagram\n  A->>B: on the line\n%%@ message m1 {"labelOnLine":true}', 'sketch', 'default-light');
    const onLine = JSON.stringify(page).match(/"t":"rect","attrs":\{[^}]*"fill":"(#[0-9a-f]+)"/i)?.[1];
    expect(onLine).toBeTruthy();
    for (const x of b) expect(x.fill).toBe(onLine);
    expect(b[0]!.fill).not.toBe(frameFill(sketch));
  });

  it('a block with no fill of its own: its labels stand on the fill of the block it is in', () => {
    const src = `${NESTED}\n%%@ block b2 {"fill":"none"}`;
    const pic = bodyOf(src, 'clean');
    const outer = backdrops(pic, 'b1')[0]!.fill;
    expect(backdrops(pic, 'b2').every((x) => x.fill === outer)).toBe(true);
  });

  it('the label part is the block itself (no data-part): a click on the condition picks the block', () => {
    for (const style of STYLES) {
      const pic = bodyOf(sample(KINDS['opt']!), style);
      const parts = itemGroups(pic, 'b1');
      expect(parts.length).toBe(2);
      for (const p of parts) {
        expect(p.t === 'g' && p.attrs['data-kind']).toBe('block');
        expect(p.t === 'g' && p.attrs['data-id']).toBe('b1');
        expect(p.t === 'g' && 'data-part' in p.attrs).toBe(false);
        expect(cls(p)).toMatch(/^el /);
      }
      // the parts keep keys of their own (the diff and the morph pair them apart)
      expect(parts.map((p) => p.key)).toEqual(['block:b1', 'label:block:b1']);
    }
  });

  it('a block link: both parts carry it, the condition is the link', () => {
    const pic = bodyOf(`${sample(KINDS['opt']!)}\n%%@ block b1 {"link":"https://example.com/"}`, 'clean');
    for (const p of itemGroups(pic, 'b1')) expect(p.t === 'g' && p.attrs['data-link']).toBe('https://example.com/');
    const label = itemGroups(pic, 'b1').find(isLabel) as { children: SceneNode[] };
    expect(label.children.some((c) => c.t === 'a')).toBe(true);
  });
});
