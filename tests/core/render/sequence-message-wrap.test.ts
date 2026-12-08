// Sequence message labels fit their arrow: they wrap at spaces to cover at most 90% of it (on the line: with their
// background), in at most 3 lines, the rest cut with "…" and the whole text as the label's tooltip; written line
// breaks are kept; a long word breaks between characters; a self message's label wraps before the next lifeline;
// the rows below make room. Both label placements, the three built-in styles.
import { describe, expect, it } from 'vitest';
import type { SceneNode, SceneText } from '../../../src/core/scene/types.js';
import type { SequenceGeometry } from '../../../src/core/render/types.js';
import { createStaticMeasurer } from '../../../src/core/text/measure.js';
import { splitSource } from '../../../src/core/meta/index.js';
import { parse } from '../../../src/core/parse/index.js';
import { render } from '../../../src/core/render/index.js';
import { makeCtx, registry } from './helpers.js';

const measure = createStaticMeasurer();
const STYLES = ['clean', 'sketch', 'mermaid'] as const;
const LONG = 'An answer far longer than the arrow it labels, so long that three lines cannot hold it all';

/** Two narrow participants 180 px apart (placed by hand: B at `bx`), a third far right; `msgs` between them. */
const near = (msgs: string, meta = '', style = 'clean', bx = 300): string => `sequenceDiagram
  participant A as Service
  participant B as Repository
  participant C as Client
${msgs}
%%@ canvas {"style":"${style}"}
%%@ participant A {"x":120,"w":80}
%%@ participant B {"x":${bx},"w":80}
%%@ participant C {"x":800,"w":80}
${meta}`;

interface Label {
  lines: string[];
  width: number;
  tip: string | null;
  onLine: boolean;
  /** The font size it is drawn at. */
  size: number;
}

/** A message's label as drawn: its lines, its widest line (measured as drawn), its tooltip, whether it is on the line. */
function labelOf(body: readonly SceneNode[], id: string): Label {
  const g = body.find((n) => n.t === 'g' && n.item?.kind === 'message' && n.item.id === id);
  if (!g || g.t !== 'g') throw new Error(`no message ${id}`);
  let text: SceneText | null = null, tip: string | null = null, onLine = false;
  const visit = (nodes: readonly SceneNode[], solid: boolean): void => {
    for (const n of nodes) {
      if (n.t === 'title') tip = n.text;
      else if (n.t === 'g' || n.t === 'a') {
        const s = n.t === 'g' && /\blook-solid\b/.test(String(n.attrs['class'] ?? ''));
        // a number badge (a disc) is not the label
        if (s && n.children.some((c) => c.t === 'circle')) continue;
        if (s && n.children.some((c) => c.t === 'rect')) onLine = true;
        visit(n.children, solid || s);
      } else if (n.t === 'text') text = n;
    }
  };
  visit(g.children, false);
  if (!text) return { lines: [], width: 0, tip, onLine, size: 0 };
  const t = text as SceneText;
  const f = { size: Number(t.attrs['font-size']), weight: (t.attrs['font-weight'] as number | undefined) ?? 400, family: String(t.attrs['font-family'] ?? '') };
  const lines = t.lines.map((l) => l.text);
  return { lines, width: Math.max(...lines.map((l) => measure.width(l, f))), tip, onLine, size: f.size };
}

/** The picture in the diagram's own style (`canvas.style`), Default Light. */
function renderProd(src: string): { result: ReturnType<typeof render> } {
  const { doc } = splitSource(src);
  const style = typeof doc.meta.canvas.style === 'string' ? doc.meta.canvas.style : 'clean';
  const theme = registry.get('default-light', style);
  return { result: render(parse(doc.code), doc.meta, theme, makeCtx(theme, doc.meta)) };
}

const geomOf = (r: ReturnType<typeof renderProd>): SequenceGeometry => r.result.geom as SequenceGeometry;
const arrowOf = (r: ReturnType<typeof renderProd>, id: string): number => {
  const m = geomOf(r).messages.get(id)!;
  return Math.abs(m.x1 - m.x0);
};

describe('sequence message labels wrap to their arrow', () => {
  for (const style of STYLES)
    for (const onLine of [false, true])
      it(`${style}, label ${onLine ? 'on' : 'above'} the line: at most 90% of the arrow, 3 lines, "…" and the whole text as tooltip`, () => {
        const r = renderProd(near(`  A->>B: Save service to Repository\n  B-->>A: ${LONG}`, `%%@ message m1 {"labelOnLine":${onLine}}\n%%@ message m2 {"labelOnLine":${onLine}}`, style));
        for (const id of ['m1', 'm2']) {
          const l = labelOf(r.result.body, id);
          expect(l.onLine, id).toBe(onLine);
          const cover = l.width + (onLine ? 12 : 0);
          expect(cover / arrowOf(r, id), `${id}: ${l.lines.join(' | ')}`).toBeLessThanOrEqual(0.9);
          expect(l.lines.length, id).toBeLessThanOrEqual(3);
        }
        const short = labelOf(r.result.body, 'm1');
        expect(short.lines.length).toBe(2);
        expect(short.lines.join(' ')).toBe('Save service to Repository');
        expect(short.tip).toBeNull();
        const long = labelOf(r.result.body, 'm2');
        expect(long.lines.length).toBe(3);
        expect(long.lines[2]!.endsWith('…')).toBe(true);
        expect(long.tip).toBe(LONG);
      });

  it('a label that fits keeps one line and no tooltip (auto-placed participants are spaced for it)', () => {
    const r = renderProd('sequenceDiagram\n  A->>B: Save service to Repository\n');
    const l = labelOf(r.result.body, 'm1');
    expect(l.lines).toEqual(['Save service to Repository']);
    expect(l.tip).toBeNull();
  });

  it('written line breaks are kept within the 3 lines', () => {
    const r = renderProd(near('  A->>C: one<br>two<br>three\n  A->>C: one<br>two<br>three<br>four'));
    expect(labelOf(r.result.body, 'm1').lines).toEqual(['one', 'two', 'three']);
    const cut = labelOf(r.result.body, 'm2');
    expect(cut.lines).toEqual(['one', 'two', 'three…']);
    expect(cut.tip).toBe('one\ntwo\nthree\nfour');
  });

  it('a word longer than the limit breaks between characters', () => {
    const word = 'Supercalifragilisticexpialidocious';
    const r = renderProd(near(`  A->>B: ${word}`, '%%@ message m1 {"labelOnLine":false}'));
    const l = labelOf(r.result.body, 'm1');
    expect(l.lines.length).toBeGreaterThan(1);
    expect(l.lines.join('')).toBe(word);
    expect(l.width / arrowOf(r, 'm1')).toBeLessThanOrEqual(0.9);
  });

  it('a self message wraps before the next lifeline on the right; the last participant\'s at 250 px', () => {
    const r = renderProd(near(`  A->>A: Parsing service from the description file\n  C->>C: ${LONG}, ${LONG}`, '', 'clean', 420));
    const g = geomOf(r);
    const a = labelOf(r.result.body, 'm1');
    expect(a.lines.length).toBeGreaterThan(1);
    const x0 = g.messages.get('m1')!.x0;
    expect(x0 + 66 + a.width).toBeLessThanOrEqual(420 - 12);
    // a lifeline closer than that: the label keeps 120 px
    const tight = renderProd(near('  A->>A: Parsing service from the description file', '', 'clean', 260));
    const t = labelOf(tight.result.body, 'm1');
    expect(t.width).toBeLessThanOrEqual(120);
    expect(t.width).toBeGreaterThan(60);
    const c = labelOf(r.result.body, 'm2');
    expect(c.width).toBeLessThanOrEqual(250);
    expect(c.lines.length).toBe(3);
    expect(c.tip).toBe(`${LONG}, ${LONG}`);
  });

  it('the rows below make room for the wrapped lines; a block around it grows', () => {
    const src = (text: string): string => near(`  loop again\n    A->>B: ${text}\n  end\n  A->>B: next`, '%%@ message m1 {"labelOnLine":false}');
    const one = renderProd(src('ok'));
    const three = renderProd(src(LONG));
    const l = labelOf(three.result.body, 'm1');
    const lh = l.size * 1.35, lines = l.lines.length;
    expect(lines).toBe(3);
    const dy = geomOf(three).messages.get('m2')!.y - geomOf(one).messages.get('m2')!.y;
    expect(dy).toBeCloseTo((lines - 1) * lh, 0);
    expect(geomOf(three).blocks.get('b1')!.h - geomOf(one).blocks.get('b1')!.h).toBeCloseTo((lines - 1) * lh, 0);
  });

  it('a process opened by a wrapped message starts at its row', () => {
    const r = renderProd(near(`  A->>+B: ${LONG}\n  B-->>-A: ok`, '%%@ message m1 {"labelOnLine":false}'));
    const g = geomOf(r);
    const act = [...g.activations.values()][0]!;
    expect(act.y0).toBeCloseTo(g.messages.get('m1')!.y - 12, 5);
  });
});
