// The style editor's simplified style (design 006): a few controls for every diagram type write a style file — radius
// in Clean's proportions, weight and text size multipliers of the style the draft was loaded from, arrow head and
// curve — and only the controls that changed; a type's own settings are item fields by path.
import { describe, expect, it } from 'vitest';
import { ThemeRegistry } from '../../../src/core/theme/registry.js';
import { validateStyle } from '../../../src/core/theme/style.js';
import { changedControls, styleFileOf, styleModelOf } from '../../../src/core/theme/style-model.js';
import type { StyleFile } from '../../../src/core/theme/types.js';

const reg = new ThemeRegistry();
const clean = reg.style('clean');
const mermaid = reg.style('mermaid');
const head = { id: 'mine', name: 'Mine', extends: 'clean' };

describe('style model', () => {
  it('reads the controls of a style', () => {
    expect(styleModelOf(clean)).toMatchObject({ handDrawn: 0, fillStyle: 'solid', radius: 10, weight: 1, textSize: 1, arrow: 'open', curve: 'curved', items: {} });
    expect(styleModelOf(reg.style('sketch'))).toMatchObject({ handDrawn: 60, fillStyle: 'hachure' });
    expect(styleModelOf(mermaid).radius).toBe(0);
    expect(styleModelOf(mermaid).font).toContain('trebuchet');
  });

  it('an untouched model writes only the head', () => {
    const f = styleFileOf({ start: clean, clean, model: styleModelOf(clean), head });
    expect(f).toEqual({ id: 'mine', name: 'Mine', extends: 'clean' });
    // a new draft: stock Mermaid's look, nothing of its own
    expect(styleFileOf({ start: mermaid, clean, model: styleModelOf(mermaid), head: { ...head, extends: 'mermaid' } })).toEqual({ id: 'mine', name: 'Mine', extends: 'mermaid' });
    expect(changedControls(styleModelOf(clean), styleModelOf(clean)).size).toBe(0);
  });

  it('radius: every item keeps its radius relative to Clean’s node', () => {
    const m = { ...styleModelOf(clean), radius: 20 };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['node']!['radius']).toBe(20);
    // Clean's group is 12 for a node of 10, its ER table 18
    expect(f['flowchart']!['group']!['radius']).toBe(24);
    expect(f['er']!['entity']!['radius']).toBe(36);
    // starting from Mermaid (radius 0), the proportions are still Clean's
    const fm = styleFileOf({ start: mermaid, clean, model: { ...styleModelOf(mermaid), radius: 5 }, head: { ...head, extends: 'mermaid' } }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(fm['flowchart']!['group']!['radius']).toBe(6);
  });

  it('weight and text size multiply the start style’s values', () => {
    const m = { ...styleModelOf(clean), weight: 2, textSize: 1.15 };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['node']!['strokeWidth']).toBe(3.2);
    expect(f['flowchart']!['edge']!['width']).toBe(2.6);
    expect(f['flowchart']!['node']!['fontSize']).toBe(Math.round(18 * 1.15));
    expect(f['sequence']!['message']!['labelSize']).toBe(Math.round(16 * 1.15));
    // a control that did not change writes nothing
    expect(f['flowchart']!['node']!['radius']).toBeUndefined();
    // layout sizes and numbered colour sets are not items
    expect(f['sequence']!['layout']).toBeUndefined();
    expect(f['mindmap']?.['sections']).toBeUndefined();
  });

  it('arrow and curve go to every connector', () => {
    const m = { ...styleModelOf(clean), arrow: 'none' as const, curve: 'straight' as const };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['edge']).toMatchObject({ arrow: 'none', curve: 0 });
    expect(f['sequence']!['message']!['arrow']).toBe('none');
    expect(f['er']!['rel']).toMatchObject({ curve: 0, routing: 'straight' });
    expect(f['state']!['transition']).toMatchObject({ arrow: 'none', curve: 0 });
  });

  it('look: only what changed; item fields by path win over the controls', () => {
    const m = { ...styleModelOf(clean), handDrawn: 40, fillStyle: 'dots' as const, items: { 'flowchart.node.fill': '@sky', 'er.entity.showTypes': true } };
    const f = styleFileOf({ start: clean, clean, model: m, head });
    expect(f.look).toEqual({ handDrawn: 40, fillStyle: 'dots' });
    expect(f.flowchart?.node?.fill).toBe('@sky');
    expect(f.er?.entity?.['showTypes']).toBe(true);
    const r = validateStyle({ ...f, schemaVersion: 1 });
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });

  it('editing a saved style in place keeps its own sections and scales its values', () => {
    const own: StyleFile = { id: 'mine', name: 'Mine', extends: 'clean', look: { handDrawn: 30 }, flowchart: { node: { fill: '@mint', strokeWidth: 2 } } };
    const r2 = new ThemeRegistry();
    r2.registerStyle(own);
    const start = r2.style('mine');
    const m = { ...styleModelOf(start), weight: 1.5 };
    const f = styleFileOf({ start, clean: r2.style('clean'), model: m, head, own });
    expect(f.look).toEqual({ handDrawn: 30 });
    expect(f.flowchart?.node).toMatchObject({ fill: '@mint', strokeWidth: 3 });
    // turning the hand-drawn font off removes the file's own
    const withHand: StyleFile = { ...own, look: { handDrawn: 30, handFont: 'Georgia, serif' } };
    r2.registerStyle(withHand);
    const s2 = r2.style('mine');
    const off = styleFileOf({ start: s2, clean, model: { ...styleModelOf(s2), handFont: '' }, head, own: withHand });
    expect(off.look).toEqual({ handDrawn: 30 });
  });

  it('round trip: a saved style reads back as the same controls, and writes itself again', () => {
    const m = { ...styleModelOf(clean), handDrawn: 30, fillStyle: 'cross-hatch' as const, font: 'Georgia, serif', handFont: 'Comic Neue, cursive', radius: 4, weight: 1.4, textSize: 1.15, arrow: 'none' as const, curve: 'straight' as const, items: { 'sequence.layout.blockSpan': 'touched' } };
    const file = styleFileOf({ start: clean, clean, model: m, head });
    expect(validateStyle({ ...file, schemaVersion: 1 }).diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    const r = new ThemeRegistry();
    r.registerStyle(file);
    const start = r.style('mine');
    const back = styleModelOf(start);
    // weight and text size are multipliers of the loaded style: 1 again
    expect(back).toEqual({ ...m, weight: 1, textSize: 1, items: {} });
    expect(start.sequence?.layout?.blockSpan).toBe('touched');
    // edited in place, untouched: the same file
    expect(styleFileOf({ start, clean, model: back, head, own: file })).toEqual(file);
    // and a further change scales what was saved (Clean's 1.6 × 1.4 = 2.2, twice that)
    expect(start.flowchart?.node?.strokeWidth).toBe(2.2);
    const again = styleFileOf({ start, clean, model: { ...back, weight: 2 }, head, own: file });
    expect(again.flowchart?.node?.strokeWidth).toBe(4.4);
  });
});
