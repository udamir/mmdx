// The style's look (design 006): hand-drawn lines and fill styles over the rendered scene. The picture is the same on
// every render (seeded by the item), the geometry is the crisp layout's, fill styles are patterns with a label halo, a
// fill the colour of the page hatches in the outline's colour; the built-in styles and Mermaid's frontmatter look.
import { describe, expect, it } from 'vitest';
import { toPortableMermaid } from '../../../src/core/export/portable.js';
import '../../../src/core/kinds/all-extras.js';
import { splitSource } from '../../../src/core/meta/index.js';
import { parse } from '../../../src/core/parse/index.js';
import { render, renderSvgString } from '../../../src/core/render/index.js';
import { createColorResolver, diagramPaletteOf } from '../../../src/core/theme/colors.js';
import { makeCtx, registry } from './helpers.js';

const FLOW = 'flowchart LR\n  A["Start"] --> B(["Next"])\n  B -.-> C[("Store")]\n';

function draw(src: string, themeId = 'default-light', idPrefix = 't-'): { svg: string; geom: string; result: ReturnType<typeof render> } {
  const { doc } = splitSource(src);
  const model = parse(doc.code);
  const theme = registry.get(themeId, typeof doc.meta.canvas.style === 'string' ? doc.meta.canvas.style : undefined);
  const ctx = makeCtx(theme, doc.meta, { idPrefix });
  const result = render(model, doc.meta, theme, ctx);
  const geom = JSON.stringify([...((result.geom as unknown as { nodes?: Map<string, unknown> }).nodes ?? [])]);
  return { svg: renderSvgString(result, ctx), geom, result };
}

describe('hand-drawn look', () => {
  it('Clean draws as before: no pattern, no extra paths', () => {
    const { svg } = draw(FLOW);
    expect(svg).not.toContain('fs-');
    expect(svg).toContain('<rect');
  });

  it('Sketch: jittered outlines drawn twice, the same on every render; the layout is the crisp one', () => {
    const a = draw(`${FLOW}%%@ canvas {"style":"sketch"}\n`), b = draw(`${FLOW}%%@ canvas {"style":"sketch"}\n`);
    expect(a.svg).toBe(b.svg);
    expect(a.geom).toBe(draw(FLOW).geom);
    const at = a.svg.indexOf('data-id="A"'), node = a.svg.slice(at, a.svg.indexOf('data-kind=', at + 10));
    expect(node).not.toContain('<rect');
    expect((node.match(/<path/g) ?? []).length).toBeGreaterThanOrEqual(3); // fill + two strokes
    expect(node).toMatch(/ Q/);
  });

  it('the diagram\'s handDrawn overrides its style\'s', () => {
    expect(draw(`${FLOW}%%@ canvas {"style":"sketch","handDrawn":0}\n`).svg).not.toMatch(/data-id="A"[^>]*>[^]*? Q/);
    expect(draw(`${FLOW}%%@ canvas {"handDrawn":50}\n`).svg).toMatch(/ Q[\d.-]+,[\d.-]+ /);
  });

  it('a type section\'s look wins over the style\'s for that type only', () => {
    registry.registerStyle({ id: 'per-type', name: 'Per type', extends: 'sketch', flowchart: { look: { handDrawn: 0, fillStyle: 'dots', font: 'Georgia, serif' } } } as never);
    const flow = draw(`${FLOW}%%@ canvas {"style":"per-type"}\n`).svg;
    expect(flow).not.toMatch(/data-id="A"[^>]*>[^]*? Q/);
    expect(flow).toContain('fs-dots');
    expect(flow).toContain('Georgia');
    // the diagram's own handDrawn still wins
    expect(draw(`${FLOW}%%@ canvas {"style":"per-type","handDrawn":40}\n`).svg).toMatch(/ Q[\d.-]+,[\d.-]+ /);
    // another type draws with the style's look (Sketch's)
    const seq = draw('sequenceDiagram\n  A->>B: hi\n%%@ canvas {"style":"per-type"}\n').svg;
    expect(seq).toMatch(/ Q[\d.-]+,[\d.-]+ /);
    expect(seq).not.toContain('Georgia');
  });
});

describe('fill styles', () => {
  it('a hatched fill is a pattern; on the page colour it hatches in the outline\'s colour, faint; labels get a halo', () => {
    const { svg } = draw(`${FLOW}%%@ node A {"fillStyle":"cross-hatch","fill":"@sky"}\n%%@ node B {"fillStyle":"hachure"}\n`);
    expect(svg).toMatch(/<pattern id="t-fs-cross-hatch-[^"]+"/);
    expect(svg).toMatch(/data-id="A"[^>]*>[^]*?fill="url\(#t-fs-cross-hatch-/);
    // B's fill is the page's white: its hatching is the outline's colour at 35 %
    expect(svg).toMatch(/<pattern id="t-fs-hachure-1f1f1f-35"/);
    expect(svg).toMatch(/data-id="B"[^>]*>[^]*?paint-order="stroke"/);
  });

  it('a preset or the base style can set it; none leaves the outline', () => {
    const { svg } = draw(`${FLOW}%%@ style.node _base {"fillStyle":"none"}\n`);
    expect(svg).toMatch(/data-id="A"[^>]*>\s*(<title>.*?<\/title>)?<rect[^>]*fill="none"/);
    const p = draw(`${FLOW}%%@ style.node dotted {"fillStyle":"dots","fill":"@lime"}\n%%@ node C {"preset":"dotted"}\n`).svg;
    expect(p).toMatch(/<pattern id="t-fs-dots-/);
  });
});

describe('built-in styles and themes', () => {
  it('Mermaid with Mermaid Default: stock Mermaid colours and font', () => {
    const { svg } = draw(`${FLOW}%%@ canvas {"style":"mermaid"}\n`, 'mermaid-default');
    expect(svg.toLowerCase()).toContain('fill="#ececff"');
    expect(svg.toLowerCase()).toContain('stroke="#9370db"');
    expect(svg).toContain('trebuchet ms');
  });

  it('the Mermaid style keeps Mermaid\'s colours in any theme (Default Light holds them)', () => {
    expect(draw(`${FLOW}%%@ canvas {"style":"mermaid"}\n`, 'dracula').svg.toLowerCase()).toContain('fill="#ececff"');
    expect(draw(`${FLOW}%%@ canvas {"style":"mermaid"}\n`, 'mermaid-dark').svg.toLowerCase()).toContain('fill="#1f2020"');
  });
});

describe('Mermaid export of the look', () => {
  const portable = (src: string): string => {
    const { doc } = splitSource(src);
    const theme = registry.get('default-light', typeof doc.meta.canvas.style === 'string' ? doc.meta.canvas.style : undefined);
    return toPortableMermaid(doc.code, doc.meta, parse(doc.code), theme, createColorResolver(theme, diagramPaletteOf(doc.meta.styles)));
  };
  it('a hand-drawn diagram exports look: handDrawn in its frontmatter', () => {
    expect(portable(`${FLOW}%%@ canvas {"style":"sketch"}\n`)).toMatch(/^---\nconfig:\n {2}look: handDrawn\n---\nflowchart LR/);
    expect(portable(`---\ntitle: T\nconfig:\n  theme: neutral\n---\n${FLOW}%%@ canvas {"handDrawn":30}\n`)).toMatch(/^---\ntitle: T\nconfig:\n {2}look: handDrawn\n {2}theme: neutral\n---\n/);
    expect(portable(FLOW)).not.toContain('look:');
    registry.registerStyle({ id: 'flow-hand', name: 'Flow by hand', extends: 'clean', flowchart: { look: { handDrawn: 30 } } } as never);
    expect(portable(`${FLOW}%%@ canvas {"style":"flow-hand"}\n`)).toContain('look: handDrawn');
    expect(portable('sequenceDiagram\n  A->>B: hi\n%%@ canvas {"style":"flow-hand"}\n')).not.toContain('look:');
  });
});
