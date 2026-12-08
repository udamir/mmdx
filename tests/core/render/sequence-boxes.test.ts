// Sequence boxes and participant spacing: a box keeps a title area above its participants (its `pad`, the title,
// then `padTop` above the heads; a box without a title is `pad` + `padTop` above them, as before), its title wraps to
// the box (at most 3 lines, the rest cut with "…" and the whole title as its tooltip), the box keeps `pad` around its
// participants (down around the mirrored feet), and no two participants' heads overlap, inside a box, across boxes
// or placed by hand.
import { describe, expect, it } from 'vitest';
import type { SceneNode, SceneText } from '../../../src/core/scene/types.js';
import type { BoxGeom, SequenceGeometry } from '../../../src/core/render/types.js';
import { parse } from '../../../src/core/parse/index.js';
import { splitSource } from '../../../src/core/meta/index.js';
import { createStaticMeasurer } from '../../../src/core/text/measure.js';
import { render } from '../../../src/core/render/index.js';
import { EXAMPLES, makeCtx, registry } from './helpers.js';

const measure = createStaticMeasurer();
type Rect = { x0: number; y0: number; x1: number; y1: number };
const rectOf = (b: BoxGeom): Rect => ({ x0: b.x - b.w / 2, y0: b.y - b.h / 2, x1: b.x + b.w / 2, y1: b.y + b.h / 2 });
const meets = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** The picture in the diagram's own style (`canvas.style`), Default Light. */
function renderProd(src: string): { result: ReturnType<typeof render> } {
  const { doc } = splitSource(src);
  const style = typeof doc.meta.canvas.style === 'string' ? doc.meta.canvas.style : 'clean';
  const theme = registry.get('default-light', style);
  return { result: render(parse(doc.code), doc.meta, theme, makeCtx(theme, doc.meta)) };
}
const geomOf = (r: ReturnType<typeof renderProd>): SequenceGeometry => r.result.geom as SequenceGeometry;

/** A box's title as drawn: its lines, its box on the page, its tooltip. */
function titleOf(body: readonly SceneNode[], id: string): { lines: string[]; rect: Rect; size: number; tip: string | null } | null {
  const g = body.find((n) => n.t === 'g' && n.item?.kind === 'box' && n.item.id === id);
  if (!g || g.t !== 'g') throw new Error(`no box ${id}`);
  let t: SceneText | null = null, tip: string | null = null;
  const visit = (ns: readonly SceneNode[]): void => {
    for (const n of ns) {
      if (n.t === 'title') tip = n.text;
      else if (n.t === 'text') t = n;
      else if (n.t === 'g' || n.t === 'a') visit(n.children);
    }
  };
  visit(g.children);
  if (!t) return null;
  const x = t as SceneText;
  const size = Number(x.attrs['font-size']);
  const f = { size, weight: (x.attrs['font-weight'] as number | undefined) ?? 400, family: String(x.attrs['font-family'] ?? '') };
  const lines = x.lines.map((l) => l.text);
  const w = Math.max(...lines.map((l) => measure.width(l, f)));
  const cx = x.lines[0]!.x;
  return { lines, size, tip, rect: { x0: cx - w / 2, x1: cx + w / 2, y0: x.lines[0]!.y - size * 0.65, y1: x.lines[x.lines.length - 1]!.y + size * 0.65 } };
}

const BOXES = `sequenceDiagram
  box Microservice Management Provider
    participant net as Network initializer
    participant vol as Volume initializer
  end
  box Edge
    participant docker as Docker Engine
  end
  participant out as Outside
  net->>vol: parse
  vol->>docker: create
  docker->>out: notify
`;

describe('a box keeps a title area above its participants', () => {
  for (const style of ['clean', 'sketch', 'mermaid'])
    for (const mirror of [false, true])
      it(`${style}${mirror ? ', mirrored' : ''}: the title clears every head, with pad above it and padTop under it`, () => {
        const r = renderProd(`${BOXES}%%@ canvas {"style":"${style}","mirror":${mirror}}`);
        const g = geomOf(r);
        const pad = style === 'mermaid' ? 10 : 12, padTop = style === 'mermaid' ? 10 : 18;
        for (const [id, members] of [['box1', ['net', 'vol']], ['box2', ['docker']]] as const) {
          const box = rectOf(g.boxes.get(id)!);
          const t = titleOf(r.result.body, id)!;
          const heads = members.map((m) => rectOf(g.participants.get(m)!));
          const feet = mirror ? members.map((m) => rectOf(g.participantFeet.get(m)!)) : [];
          for (const h of [...heads, ...feet]) expect(meets(t.rect, h), `${id} title over ${JSON.stringify(h)}`).toBe(false);
          const headTop = Math.min(...heads.map((h) => h.y0));
          // the title area: pad, the title's lines, padTop
          expect(box.y0).toBeCloseTo(headTop - pad - t.lines.length * t.size * 1.3 - padTop, 5);
          expect(t.rect.y1).toBeLessThanOrEqual(headTop - padTop + 0.5);
          expect(t.rect.y0).toBeGreaterThanOrEqual(box.y0 + pad - 0.5);
          // pad around the participants
          expect(box.x0).toBeCloseTo(Math.min(...heads.map((h) => h.x0)) - pad, 5);
          expect(box.x1).toBeCloseTo(Math.max(...heads.map((h) => h.x1)) + pad, 5);
          if (mirror) expect(box.y1).toBeCloseTo(Math.max(...feet.map((f) => f.y1)) + pad, 5);
        }
        // the page holds the boxes
        const b = r.result.bounds;
        for (const id of ['box1', 'box2']) expect(rectOf(g.boxes.get(id)!).y0).toBeGreaterThanOrEqual(b.y);
      });

  it('a box without a title keeps its look: 30 px above the heads, 12 px around them (Clean)', () => {
    const r = renderProd('sequenceDiagram\n  box\n    participant A\n    participant B\n  end\n  A->>B: hi\n');
    const g = geomOf(r);
    const box = rectOf(g.boxes.get('box1')!), a = rectOf(g.participants.get('A')!), b = rectOf(g.participants.get('B')!);
    expect(titleOf(r.result.body, 'box1')).toBeNull();
    expect(box.y0).toBeCloseTo(a.y0 - 30, 5);
    expect(box.x0).toBeCloseTo(a.x0 - 12, 5);
    expect(box.x1).toBeCloseTo(b.x1 + 12, 5);
    expect(r.result.bounds.y).toBeLessThanOrEqual(box.y0 - 10);
  });

  it('a box\'s own pad and padTop (its metadata) are honoured', () => {
    const r = renderProd(`${BOXES}%%@ box box1 {"pad":30,"padTop":40}`);
    const g = geomOf(r);
    const box = rectOf(g.boxes.get('box1')!), t = titleOf(r.result.body, 'box1')!;
    const net = rectOf(g.participants.get('net')!), vol = rectOf(g.participants.get('vol')!);
    expect(box.x0).toBeCloseTo(net.x0 - 30, 5);
    expect(box.x1).toBeCloseTo(vol.x1 + 30, 5);
    expect(box.y0).toBeCloseTo(net.y0 - 30 - t.lines.length * t.size * 1.3 - 40, 5);
    // the other box keeps the style's
    const b2 = rectOf(g.boxes.get('box2')!), d = rectOf(g.participants.get('docker')!);
    expect(b2.x0).toBeCloseTo(d.x0 - 12, 5);
  });

  it('a long title wraps to the box; past 3 lines it is cut with "…" and the whole title is its tooltip', () => {
    // box1's title is wider than its one participant but fits in 3 lines; box2's does not
    const wide = 'Microservice Management Provider with a wide title';
    const long = 'Microservice Management Provider with a title much wider than its only participant';
    const r = renderProd(`sequenceDiagram\n  box ${wide}\n    participant A as Alpha\n  end\n  box ${long} ${long} ${long}\n    participant B as Beta\n  end\n  A->>B: hi\n`);
    const g = geomOf(r);
    for (const id of ['box1', 'box2']) {
      const box = rectOf(g.boxes.get(id)!), t = titleOf(r.result.body, id)!;
      expect(t.lines.length).toBeGreaterThan(1);
      expect(t.lines.length).toBeLessThanOrEqual(3);
      expect(t.rect.x0).toBeGreaterThanOrEqual(box.x0 + 12 - 0.5);
      expect(t.rect.x1).toBeLessThanOrEqual(box.x1 - 12 + 0.5);
    }
    expect(titleOf(r.result.body, 'box1')!.tip).toBeNull();
    const cut = titleOf(r.result.body, 'box2')!;
    expect(cut.lines.length).toBe(3);
    expect(cut.lines[2]!.endsWith('…')).toBe(true);
    expect(cut.tip).toBe(`${long} ${long} ${long}`);
    // both boxes' titles clear their heads, whatever their number of lines
    for (const [id, p] of [['box1', 'A'], ['box2', 'B']] as const) expect(meets(titleOf(r.result.body, id)!.rect, rectOf(g.participants.get(p)!))).toBe(false);
  });
});

/** Every pair of visible heads (and feet) apart; boxes apart and around their members. */
function expectApart(src: string, where: string): void {
  const r = renderProd(src);
  const g = geomOf(r);
  const heads = [...g.participants.entries()];
  for (let i = 0; i < heads.length; i++)
    for (let j = i + 1; j < heads.length; j++) {
      const a = rectOf(heads[i]![1]), b = rectOf(heads[j]![1]);
      // heads in one row (created participants' heads sit at their message's row)
      if (a.y1 <= b.y0 || b.y1 <= a.y0) continue;
      expect(meets(a, b), `${where}: ${heads[i]![0]} and ${heads[j]![0]} overlap`).toBe(false);
    }
  const boxes = [...g.boxes.values()].map(rectOf);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(meets(boxes[i]!, boxes[j]!), `${where}: boxes ${i} and ${j} overlap`).toBe(false);
  // a participant outside a box is not inside one's frame
  const { doc } = splitSource(src);
  const model = parse(doc.code);
  if (model.type !== 'sequence') return;
  const inBox = new Set(model.boxes.flatMap((b) => b.members));
  for (const [id, h] of heads) {
    if (inBox.has(id)) continue;
    for (const b of boxes) expect(meets(rectOf(h), b), `${where}: ${id} inside a box`).toBe(false);
  }
}

describe('participant heads never overlap', () => {
  it('participants placed by hand on top of each other are pushed apart, inside and across boxes', () => {
    const src = `${BOXES}%%@ participant net {"x":200,"w":250}\n%%@ participant vol {"x":260,"w":250}\n%%@ participant docker {"x":300,"w":250}\n%%@ participant out {"x":320}`;
    expectApart(src, 'hand-placed');
    const g = geomOf(renderProd(src));
    const net = rectOf(g.participants.get('net')!), vol = rectOf(g.participants.get('vol')!), docker = rectOf(g.participants.get('docker')!);
    // 10 px between heads in a box; the boxes' pads and 10 px between boxes
    expect(vol.x0 - net.x1).toBeCloseTo(10, 5);
    expect(docker.x0 - vol.x1).toBeCloseTo(12 + 10 + 12, 5);
    expect(rectOf(g.boxes.get('box2')!).x0 - rectOf(g.boxes.get('box1')!).x1).toBeCloseTo(10, 5);
  });

  it('participants placed apart by hand stay where they are', () => {
    const g = geomOf(renderProd('sequenceDiagram\n  participant A\n  participant B\n  A->>B: hi\n%%@ participant A {"x":100}\n%%@ participant B {"x":600}'));
    expect(g.participants.get('A')!.x).toBe(100);
    expect(g.participants.get('B')!.x).toBe(600);
  });

  it('random sequences: no two heads overlap, boxes neither', () => {
    let seed = 7;
    const rnd = (n: number): number => ((seed = (seed * 1103515245 + 12345) % 2147483648) % n);
    for (let k = 0; k < 60; k++) {
      const n = 2 + rnd(6);
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const lines: string[] = ['sequenceDiagram'];
      const meta: string[] = [];
      let i = 0;
      while (i < n) {
        const span = 1 + rnd(3);
        const boxed = rnd(2) === 0;
        if (boxed) lines.push(`  box ${rnd(2) ? 'Group ' + 'title '.repeat(rnd(8)) : ''}`.trimEnd());
        for (const id of ids.slice(i, i + span)) lines.push(`    participant ${id} as ${'Name '.repeat(1 + rnd(4)).trim()}`);
        if (boxed) lines.push('  end');
        i += span;
      }
      for (const id of ids) {
        const m: Record<string, unknown> = {};
        if (rnd(2)) m['x'] = rnd(900);
        if (rnd(3) === 0) m['w'] = 40 + rnd(260);
        if (rnd(4) === 0) m['wrap'] = true;
        if (Object.keys(m).length) meta.push(`%%@ participant ${id} ${JSON.stringify(m)}`);
      }
      for (let m = 0; m < 4; m++) lines.push(`  ${ids[rnd(n)]}->>${ids[rnd(n)]}: message ${m}`);
      const mirror = rnd(2) === 0;
      expectApart(`${lines.join('\n')}\n%%@ canvas {"mirror":${mirror}}\n${meta.join('\n')}`, `random ${k}`);
    }
  });

  it('every example', () => {
    for (const ex of EXAMPLES) if (/^\s*sequenceDiagram/m.test(ex.src)) expectApart(ex.src, ex.name);
  });
});
