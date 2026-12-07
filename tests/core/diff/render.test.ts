import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createContext } from '../../../src/core/context.js';
import { diffDiagrams, renderDiff, renderDiffToSvg } from '../../../src/core/diff/all.js';
import { annotate } from '../../../src/core/diff/annotate.js';
import { diffReport, unifiedDiff } from '../../../src/core/diff/index.js';
import type { RenderResult } from '../../../src/core/render/types.js';
import type { SceneGroup } from '../../../src/core/scene/types.js';
import { createStaticMeasurer } from '../../../src/core/text/measure.js';

const sample = (name: string) => [0, 1].map((i) => readFileSync(`apps/studio-site/diff-samples/${name}.${i ? 'after' : 'before'}.mmd`, 'utf8')) as [string, string];

describe('renderDiff with layout off', () => {
  const boxes = (g: RenderResult['geom']): Map<string, { x: number; y: number; w: number; h: number }> => {
    const m = new Map<string, { x: number; y: number; w: number; h: number }>();
    const r = g as unknown as Record<string, Map<string, { x: number; y: number; w: number; h: number }> | undefined>;
    for (const k of ['nodes', 'entities', 'groups']) for (const [id, b] of r[k] ?? []) m.set(`${k}:${id}`, b);
    return m;
  };
  const same = (p: { x: number; y: number; w: number; h: number } | undefined, q: { x: number; y: number; w: number; h: number } | undefined): boolean =>
    !!p && !!q && Math.abs(p.x - q.x) < 0.6 && Math.abs(p.y - q.y) < 0.6 && Math.abs(p.w - q.w) < 0.6 && Math.abs(p.h - q.h) < 0.6;

  it.each([
    ['flowchart', 'flowchart TB\n  subgraph S [Sub]\n    A --> B\n    X\n  end\n  B --> C\n  C --> D\n', 'flowchart TB\n  subgraph S [Sub]\n    A --> B\n    Y\n  end\n  B --> C\n  A --> E\n'],
    ['state', 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy\n  Busy --> Old\n  state Comp {\n    a --> b\n  }\n  Busy --> Comp\n', 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy\n  Busy --> New\n  state Comp {\n    a --> b\n  }\n  Idle --> Comp\n'],
    ['ER', 'erDiagram\n  A ||--o{ B : has\n  B ||--|{ C : x\n  A ||--o{ D : y\n', 'erDiagram\n  A ||--o{ B : has\n  B ||--|{ E : x\n  E ||--o{ C : z\n'],
  ])('%s laid out automatically: kept items where after has them, removed ones where before had them, added ones as after', (_, before, after) => {
    const ctx = createContext();
    const on = renderDiff(before, after, ctx), off = renderDiff(before, after, ctx, { ignore: { layout: true } });
    const B = boxes(on.before.result.geom), A = boxes(on.after.result.geom);
    expect(off.layoutAligned).toBe(true);
    // the after picture is the after version as drawn
    for (const [k, b] of boxes(off.after.result.geom)) expect(same(b, A.get(k)), `after ${k}`).toBe(true);
    // before: every kept item on the after version's place, a removed one on its own
    const OB = boxes(off.before.result.geom);
    expect([...OB.keys()].some((k) => !A.has(k))).toBe(true);
    for (const [k, b] of OB) expect(same(b, A.get(k) ?? B.get(k)), `before ${k}`).toBe(true);
    // merged: the same, removed items (`~del`) where before had them
    const M = boxes(off.merged!.result.geom);
    expect([...M.keys()].some((k) => k.endsWith('~del'))).toBe(true);
    for (const [k, b] of M) expect(same(b, k.endsWith('~del') ? B.get(k.slice(0, -4)) : A.get(k)), `merged ${k}`).toBe(true);
    // the code panels still compare the sources as written: no pinned places in them
    expect(off.sources.before).not.toContain('%%@');
  });
});

describe('renderDiff', () => {
  it('renders before, merged and after in one coordinate space, changes in drawing order', () => {
    const d = renderDiff(...sample('architecture'), createContext());
    expect(d.merged).not.toBeNull();
    expect(d.changes.length).toBe(d.diff.counts.added + d.diff.counts.removed + d.diff.counts.changed);
    for (const r of [d.before, d.after, d.merged!]) {
      expect(r.result.bounds.x).toBeGreaterThanOrEqual(d.bounds.x);
      expect(r.result.bounds.x + r.result.bounds.w).toBeLessThanOrEqual(d.bounds.x + d.bounds.w + 0.01);
    }
    expect(d.before.themeId).toBe(d.after.themeId);
  });

  it('filters: hidden added items and ignored facets leave the change list', () => {
    const [a, b] = sample('architecture');
    const all = renderDiff(a, b, createContext());
    const some = renderDiff(a, b, createContext(), { hide: { added: true }, ignore: { style: true } });
    expect(some.changes.some((c) => c.status === 'added')).toBe(false);
    expect(some.changes.some((c) => c.facets.includes('style'))).toBe(false);
    expect(some.raw.counts).toEqual(all.raw.counts);
    expect(some.sources.after).not.toContain('classDef');
  });
});

describe('change badges', () => {
  it('sit off the item at its outline corner, growing up and right: never over a label or node text', () => {
    const d = renderDiff('flowchart LR\n  A[Alpha] -->|old| B[Beta]\n  C[Gamma]', 'flowchart LR\n  A[Alpha] -->|new| B[Beta]\n  C[Gamma Ray]', createContext());
    const a = annotate({ view: 'merged', result: d.merged!.result, before: d.before.result, changes: d.changes, measure: d.merged!.rctx.measure });
    const hls = a.overlay.filter((n): n is SceneGroup => n.t === 'g' && String(n.attrs['class']).includes('dx-hl'));
    expect(hls.map((h) => h.attrs['data-key']).sort()).toEqual(['edge:A->B', 'node:C']);
    for (const h of hls) {
      // the item's outline (a node's box, an edge's label) and the badge's anchor
      const outline = h.children.find((c) => c.t === 'rect' && c.attrs['class'] === 'dx-outline')!;
      const wrap = h.children.find((c): c is SceneGroup => c.t === 'g' && String(c.attrs['transform']).startsWith('translate('))!;
      const [ax, ay] = String(wrap.attrs['transform']).slice(10, -1).split(' ').map(Number);
      const o = outline.t === 'rect' ? outline.attrs : {};
      expect([ax, ay]).toEqual([Number(o['x']) + Number(o['width']), Number(o['y'])]);
      // the pill: right of and above its anchor (3 px overlap with the outline's corner)
      const pill = (wrap.children[0] as SceneGroup).children.find((c) => c.t === 'rect')!;
      const p = pill.t === 'rect' ? pill.attrs : {};
      expect(Number(p['x'])).toBeGreaterThanOrEqual(-3);
      expect(Number(p['y']) + Number(p['height'])).toBeLessThanOrEqual(3);
    }
  });
});

describe('renderDiffToSvg', () => {
  it('is deterministic and marks text changes with fixed classes', async () => {
    const [a, b] = sample('architecture');
    const ctx = () => createContext({ measure: createStaticMeasurer(), idPrefix: 'd-' });
    const s1 = await renderDiffToSvg(a, b, { ctx: ctx() });
    const s2 = await renderDiffToSvg(a, b, { ctx: ctx() });
    expect(s1).toBe(s2);
    expect(s1.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(s1).toContain('<tspan class="dx-ins">');
    expect(s1).toContain('class="dx-hl dx-added"');
    expect(s1).not.toMatch(/[​‌‍⁠]/);
  });

  it('composes side by side with titles', async () => {
    const svg = await renderDiffToSvg(...sample('schema'), { view: 'side', titles: { before: 'main', after: 'feature' } });
    expect(svg).toContain('>main</tspan>');
    expect(svg).toContain('data-mmdx-diff="side"');
  });

  it('escapes diagram text', async () => {
    const svg = await renderDiffToSvg('flowchart LR\n  a[A] --> b[B]', 'flowchart LR\n  a["<script>x</script>"] --> b[B]');
    expect(svg).not.toContain('<script>');
  });
});

describe('reports', () => {
  it('markdown lists counts and every change, escaped', () => {
    const d = diffDiagrams(...sample('architecture'));
    const md = diffReport(d, { format: 'markdown', before: { id: 'abc123' }, after: { id: 'def456', message: 'Add tracing' }, name: 'arch' });
    expect(md).toContain('### Diagram changes: arch');
    expect(md).toContain('`abc123`');
    expect(md).toMatch(/\*\*\d+\*\* added/);
    expect(md).toContain('#### Removed');
    const json = JSON.parse(diffReport(d, { format: 'json' }));
    expect(json.version).toBe(1);
    expect(json.items.every((x: { status: string }) => x.status !== 'unchanged')).toBe(true);
  });

  it('unified diff has standard headers and hunks', () => {
    const p = unifiedDiff('a\nb\nc\nd\n', 'a\nB\nc\nd\ne\n', { name: 'x.mmdx', context: 1 });
    expect(p).toBe('--- a/x.mmdx\n+++ b/x.mmdx\n@@ -1,4 +1,5 @@\n a\n-b\n+B\n c\n d\n+e\n');
    expect(unifiedDiff('same', 'same')).toBe('');
  });

  it('unified diff of the samples applies with git apply', () => {
    const pairs: [string, string][] = [...['architecture', 'sequence', 'er-many'].map(sample), ['a\nb\nc', 'a\nB\nc'], ['a\nb\n', 'a\nb\nc'], ['x\ny', 'x\ny\n']];
    for (const [a, b] of pairs) {
      const dir = mkdtempSync(join(tmpdir(), 'mmdx-diff-'));
      writeFileSync(join(dir, 'diagram.mmdx'), a);
      writeFileSync(join(dir, 'x.patch'), unifiedDiff(a, b));
      execFileSync('git', ['apply', '--unidiff-zero', 'x.patch'], { cwd: dir });
      expect(readFileSync(join(dir, 'diagram.mmdx'), 'utf8')).toBe(b);
    }
  });
});

describe('report links (old D7)', () => {
  it('a version URL is linked only when the link policy allows it, and cannot end the link early', async () => {
    const { diffReport } = await import('../../../src/core/diff/report.js');
    const { diffDiagrams } = await import('../../../src/core/diff/all.js');
    const d = diffDiagrams('flowchart LR\n  A', 'flowchart LR\n  A --> B');
    const md = (url: string): string => diffReport(d, { format: 'markdown', name: 'x', before: { id: 'v1', url }, after: { id: 'v2' } });
    expect(md('javascript:alert(1)')).not.toContain('javascript:');
    expect(md('https://example.com/a>b')).toContain('(<https://example.com/a%3Eb>)');
    expect(md('https://example.com/v1')).toContain('[`v1`](<https://example.com/v1>)');
  });
});

describe('renderDiffWith parses each code once (P13)', () => {
  it('two versions: two parses, not four', async () => {
    const { renderDiffWith } = await import('../../../src/core/diff/render.js');
    const { ALL_KINDS } = await import('../../../src/core/pipeline.js');
    let parses = 0;
    const flow = ALL_KINDS.flowchart!;
    const kinds = { ...ALL_KINDS, flowchart: { ...flow, parse: (code: string) => (parses++, flow.parse(code)) } };
    renderDiffWith(kinds, 'flowchart LR\n  A --> B\n', 'flowchart LR\n  A --> C\n', createContext());
    expect(parses).toBe(2);
  });
});
